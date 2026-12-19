import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { parseArgs } from "node:util";
import { PROJECT_ROOT, isMain, reportError } from "./config.ts";
import { parseReleaseTag, validateRepository, verifyPackage } from "./verify-package.ts";
import { renderChangelogSection, renderInstallationSection, updateReleaseBody } from "./release.ts";

const COMMIT_PATTERN = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/iu;
const ASSET_NAMES = ["module.json", "module.zip"];

/** Validated version, tag, release channel, and immutable source commit used during publication. */
export type ReleaseRequest = ReturnType<typeof normalizeReleaseRequest>;
interface Release {
  id: number;
  tag_name: string;
  prerelease: boolean;
  draft: boolean;
  body: string | null;
  html_url?: string;
}
interface ReleaseAsset {
  id: number;
  name: string;
  state: string;
  size: number;
  digest?: string | null;
}
interface GitObject {
  sha: string;
  type: string;
}
/**
 * Optional JSON payload, binary asset body, content type, and upload-host selection for a GitHub
 * request.
 */
export interface RequestOptions {
  json?: Record<string, unknown>;
  body?: Buffer;
  contentType?: string;
  upload?: boolean;
}
/** GitHub release client used to manage tags, drafts, and their assets. */
export interface GitHubApi {
  /**
   * Send an authenticated GitHub API or asset upload request.
   *
   * @param method - HTTP method.
   * @param resource - Repository API path beginning with `/repos/`.
   * @param options - Request payload and upload options.
   * @returns The decoded response, or null for a response without content.
   */
  request<T>(method: string, resource: string, options?: RequestOptions): Promise<T>;
}
type ArtifactFile = ReturnType<typeof loadArtifacts>["files"][number];

/**
 * Validate the release version, its channel, and the full source commit SHA.
 *
 * @param version - Semantic version without a `v` prefix.
 * @param channel - Either `stable` or `prerelease`, matching the version.
 * @param commit - Full Git commit SHA for the release.
 */
export function normalizeReleaseRequest(version: unknown, channel: unknown, commit: unknown) {
  if (channel !== "stable" && channel !== "prerelease") {
    throw new Error("Release channel must be stable or prerelease.");
  }
  const parsed = parseReleaseTag(version);
  const prerelease = parsed.version.split("+")[0].includes("-");
  if ((channel === "prerelease") !== prerelease) {
    throw new Error(
      channel === "stable"
        ? "The stable workflow requires a version without a prerelease suffix."
        : "The prerelease workflow requires a suffix such as 14.0.1-rc.1.",
    );
  }
  if (typeof commit !== "string" || !COMMIT_PATTERN.test(commit)) {
    throw new Error("A full Git commit SHA is required; branches and abbreviated SHAs are not accepted.");
  }
  return { version: parsed.version, tag: parsed.version, channel, commit: commit.toLowerCase(), prerelease };
}

/**
 * Create the HTML comment used to recognize a draft for this publication.
 *
 * @param request - Tag, channel, and source commit identifying the draft.
 */
export function publicationMarker({ tag, channel, commit }: Pick<ReleaseRequest, "tag" | "channel" | "commit">) {
  return `<!-- foundry-module-template:publication ${tag} ${channel} ${commit} -->`;
}

/**
 * Create an authenticated GitHub client for release metadata and asset uploads.
 *
 * @param token - GitHub token with access to the release repository.
 * @param fetchImplementation - Fetch implementation used for outgoing requests.
 */
export function createGitHubApi(token: string | undefined, fetchImplementation = fetch): GitHubApi {
  if (typeof token !== "string" || !token.trim()) throw new Error("GH_TOKEN is required to publish a release.");
  return {
    async request<T>(
      method: string,
      resource: string,
      { json, body, contentType, upload = false }: RequestOptions = {},
    ): Promise<T> {
      if (!resource.startsWith("/repos/") || resource.includes("#")) {
        throw new Error("GitHub requests must use repository API paths.");
      }
      const response = await fetchImplementation(`https://${upload ? "uploads" : "api"}.github.com${resource}`, {
        method,
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${token}`,
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "foundryvtt-module-template-release",
          ...(json !== undefined ? { "Content-Type": "application/json" } : {}),
          ...(body !== undefined ? { "Content-Type": contentType ?? "application/octet-stream" } : {}),
        },
        body: json !== undefined ? JSON.stringify(json) : body,
        redirect: "error",
        signal: AbortSignal.timeout(upload ? 180000 : 30000),
      });
      if (!response.ok) {
        const error = new Error(`GitHub returned HTTP ${response.status} for ${method} ${resource}.`);
        throw Object.assign(error, { status: response.status });
      }
      return (response.status === 204 ? null : await response.json()) as T;
    },
  };
}

async function optionalGet<T>(api: GitHubApi, resource: string) {
  try {
    return await api.request<T>("GET", resource);
  } catch (error) {
    if (error instanceof Error && "status" in error && error.status === 404) return null;
    throw error;
  }
}

async function listAll<T>(api: GitHubApi, resource: string): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; page <= 100; page += 1) {
    const result = await api.request<T[]>("GET", `${resource}?per_page=100&page=${page}`);
    if (!Array.isArray(result)) throw new Error("GitHub returned an invalid collection.");
    items.push(...result);
    if (result.length < 100) return items;
  }
  throw new Error("GitHub collection exceeds the supported pagination limit.");
}

async function tagCommit(api: GitHubApi, base: string, tag: string) {
  const reference = await optionalGet<{ object: GitObject }>(api, `${base}/git/ref/tags/${encodeURIComponent(tag)}`);
  if (!reference) return null;
  let object = reference.object;
  const seen = new Set();
  for (let depth = 0; depth < 16; depth += 1) {
    if (!object || !COMMIT_PATTERN.test(object.sha ?? "") || seen.has(object.sha)) {
      throw new Error("The release tag does not resolve to a valid commit.");
    }
    if (object.type === "commit") return object.sha.toLowerCase();
    if (object.type !== "tag") throw new Error("The release tag must reference a Git commit.");
    seen.add(object.sha);
    object = (await api.request<{ object: GitObject }>("GET", `${base}/git/tags/${object.sha}`)).object;
  }
  throw new Error("The annotated release tag has too many nested tag objects.");
}

function assertMatchingCommit(actual: string | null, request: ReleaseRequest) {
  if (actual !== request.commit) {
    throw new Error(`Tag ${request.tag} points to a different commit. Existing tags are never moved.`);
  }
}

function assertOwnedDraft(release: Release, request: ReleaseRequest) {
  if (!release.draft) throw new Error("The release is already published; published releases are never replaced.");
  if (
    !Number.isSafeInteger(release.id) ||
    release.id <= 0 ||
    release.tag_name !== request.tag ||
    release.prerelease !== request.prerelease ||
    typeof release.body !== "string" ||
    !release.body.includes(publicationMarker(request))
  ) {
    throw new Error("The existing draft does not belong to this exact tag, channel, and commit.");
  }
}

function compareStableVersions(left: string, right: string) {
  const a = parseReleaseTag(left).version.split("+")[0];
  // Interpret historical tags for comparison without allowing prefixes on new releases.
  const previousTag = typeof right === "string" && right.startsWith("v") ? right.slice(1) : right;
  const b = parseReleaseTag(previousTag).version.split("+")[0];
  if (a.includes("-") || b.includes("-")) throw new Error("Latest stable release has an unexpected prerelease tag.");
  const leftParts = a.split(".").map(BigInt);
  const rightParts = b.split(".").map(BigInt);
  for (let index = 0; index < 3; index += 1) {
    if (leftParts[index] !== rightParts[index]) return leftParts[index] > rightParts[index] ? 1 : -1;
  }
  return 0;
}

async function assertStablePromotion(api: GitHubApi, base: string, request: ReleaseRequest) {
  if (request.prerelease) return;
  const latest = await optionalGet<Release>(api, `${base}/releases/latest`);
  if (latest && compareStableVersions(request.version, latest.tag_name) <= 0) {
    throw new Error(
      "A stable release must be newer than the current latest stable release; the update feed cannot move backwards.",
    );
  }
}

function assetMatches(asset: ReleaseAsset, file: ArtifactFile, { requireDigest = false } = {}) {
  return (
    asset.name === file.name &&
    asset.state === "uploaded" &&
    asset.size === file.bytes.length &&
    (asset.digest ? asset.digest === file.digest : !requireDigest)
  );
}

function assertExpectedAssets(assets: ReleaseAsset[]) {
  const names = new Set();
  for (const asset of assets) {
    if (
      !ASSET_NAMES.includes(asset.name) ||
      names.has(asset.name) ||
      !Number.isSafeInteger(asset.id) ||
      asset.id <= 0
    ) {
      throw new Error("The draft contains unexpected or duplicate assets; they will not be changed.");
    }
    names.add(asset.name);
  }
}

function loadArtifacts(artifactDirectory: string, request: ReleaseRequest, repository: string, projectRoot: string) {
  const directory = path.resolve(artifactDirectory);
  const info = fs.lstatSync(directory);
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error("Artifacts must be in a regular directory.");
  const files = ASSET_NAMES.map((name) => {
    const filename = path.join(directory, name);
    const stat = fs.lstatSync(filename);
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error(`Artifact must be a regular file: ${name}`);
    const bytes = fs.readFileSync(filename);
    return {
      name,
      bytes,
      digest: `sha256:${createHash("sha256").update(bytes).digest("hex")}`,
      contentType: name.endsWith(".json") ? "application/json" : "application/zip",
    };
  });
  const verified = verifyPackage({
    projectRoot,
    manifestPath: path.join(directory, "module.json"),
    zipPath: path.join(directory, "module.zip"),
    tag: request.tag,
    repository,
  });
  return {
    files,
    installation: renderInstallationSection({ tag: request.tag, repository, moduleId: verified.manifest.id }),
    changes: renderChangelogSection(verified.changelog),
  };
}

/**
 * Create or resume a matching release draft, verify its assets, and publish it when requested.
 *
 * @param options - Version, channel, source commit, repository, artifact paths, optional API client,
 *   and draft-only flag.
 * @returns The confirmed release ID, URL, state, and uploaded asset metadata.
 */
export async function publishRelease({
  version,
  channel,
  commit,
  repository,
  draftOnly = false,
  projectRoot = PROJECT_ROOT,
  artifactDirectory = path.join(projectRoot, "artifacts"),
  api,
}: {
  version?: string;
  channel?: string;
  commit?: string;
  repository?: string;
  draftOnly?: boolean;
  projectRoot?: string;
  artifactDirectory?: string;
  api?: GitHubApi;
}) {
  const request = normalizeReleaseRequest(version, channel, commit);
  repository = validateRepository(repository);
  const artifacts = loadArtifacts(artifactDirectory, request, repository, projectRoot);
  api ??= createGitHubApi(process.env.GH_TOKEN);
  const base = `/repos/${repository}`;
  const currentCommit = await tagCommit(api, base, request.tag);
  if (currentCommit) assertMatchingCommit(currentCommit, request);

  const matching = (await listAll<Release>(api, `${base}/releases`)).filter(
    (release) => release.tag_name === request.tag,
  );
  if (matching.length > 1) throw new Error("Multiple releases use this tag; publication is ambiguous.");
  let release = matching[0];
  if (release) {
    assertOwnedDraft(release, request);
    if (!currentCommit) throw new Error("The existing draft is missing its associated tag.");
  }
  await assertStablePromotion(api, base, request);

  if (!currentCommit) {
    try {
      await api.request("POST", `${base}/git/refs`, { json: { ref: `refs/tags/${request.tag}`, sha: request.commit } });
    } catch (error) {
      if (!(error instanceof Error && "status" in error && error.status === 422)) throw error;
      assertMatchingCommit(await tagCommit(api, base, request.tag), request);
    }
  }
  if (!release) {
    const body = updateReleaseBody(publicationMarker(request) + "\n", artifacts.installation, artifacts.changes);
    release = await api.request<Release>("POST", `${base}/releases`, {
      json: {
        tag_name: request.tag,
        target_commitish: request.commit,
        name: request.tag,
        body,
        draft: true,
        prerelease: request.prerelease,
        make_latest: "false",
      },
    });
    assertOwnedDraft(release, request);
  }

  const assetPath = `${base}/releases/${release.id}/assets`;
  const existingAssets = await listAll<ReleaseAsset>(api, assetPath);
  assertExpectedAssets(existingAssets);
  for (const file of artifacts.files) {
    const existing = existingAssets.find((asset) => asset.name === file.name);
    if (existing && assetMatches(existing, file, { requireDigest: true })) continue;
    if (existing) await api.request("DELETE", `${base}/releases/assets/${existing.id}`);
    const uploaded = await api.request<ReleaseAsset>("POST", `${assetPath}?name=${encodeURIComponent(file.name)}`, {
      upload: true,
      body: file.bytes,
      contentType: file.contentType,
    });
    if (!assetMatches(uploaded, file))
      throw new Error(`GitHub did not confirm the expected uploaded asset: ${file.name}`);
  }

  const confirmedAssets = await listAll<ReleaseAsset>(api, assetPath);
  assertExpectedAssets(confirmedAssets);
  if (
    confirmedAssets.length !== artifacts.files.length ||
    artifacts.files.some((file) => !confirmedAssets.some((asset) => assetMatches(asset, file)))
  ) {
    throw new Error("Both expected assets must be confirmed before the draft can be published.");
  }
  assertMatchingCommit(await tagCommit(api, base, request.tag), request);
  const freshRelease = await api.request<Release>("GET", `${base}/releases/${release.id}`);
  assertOwnedDraft(freshRelease, request);
  await assertStablePromotion(api, base, request);
  const updated = await api.request<Release>("PATCH", `${base}/releases/${release.id}`, {
    json: {
      body: updateReleaseBody(freshRelease.body, artifacts.installation, artifacts.changes),
      draft: draftOnly,
      prerelease: request.prerelease,
      make_latest: draftOnly || request.prerelease ? "false" : "true",
    },
  });
  if (updated.draft !== draftOnly || updated.tag_name !== request.tag || updated.prerelease !== request.prerelease) {
    throw new Error("GitHub did not confirm the expected release state.");
  }
  return {
    ...request,
    draft: updated.draft,
    releaseId: updated.id,
    url: updated.html_url ?? `https://github.com/${repository}/releases/tag/${encodeURIComponent(request.tag)}`,
    assets: confirmedAssets.map(({ name, size, digest }) => ({ name, size, digest })),
  };
}

async function main() {
  const { values } = parseArgs({
    options: {
      version: { type: "string" },
      channel: { type: "string" },
      commit: { type: "string" },
      repository: { type: "string" },
      "draft-only": { type: "boolean", default: false },
      artifacts: { type: "string", default: "artifacts" },
    },
  });
  const result = await publishRelease({
    draftOnly: values["draft-only"],
    version: values.version,
    channel: values.channel,
    commit: values.commit,
    repository: values.repository ?? process.env.GITHUB_REPOSITORY,
    artifactDirectory: path.resolve(PROJECT_ROOT, values.artifacts),
  });
  const status = result.draft ? "Prepared draft" : "Published";
  console.log(`${status} ${result.tag} at ${result.commit}: ${result.url}`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `## ${status} ${result.tag}\n\n[Open the ${result.channel}](${result.url}).\n\nTag commit: \`${result.commit}\`.\n`,
    );
  }
}

if (isMain(import.meta.url)) void main().catch(reportError);
