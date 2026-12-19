import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { PROJECT_ROOT, isMain } from "./config.ts";

const UPSTREAM_REPOSITORY = "p4535992/foundryvtt-module-template-ts";
const ALLOWED_FILES = new Set([
  ".github/workflows/release.yml",
  "LICENSE",
  "README.md",
  "build/build.ts",
  "build/check-dist.ts",
  "build/check-source.ts",
  "build/clean.ts",
  "build/config.ts",
  "build/foundry-cli.d.ts",
  "build/foundry.ts",
  "build/identity.ts",
  "build/link.ts",
  "build/packs.ts",
  "build/publish-release.ts",
  "build/release.ts",
  "build/verify-package.ts",
  "foundryconfig.example.json",
  "package-lock.json",
  "package.json",
  "src/foundry.d.ts",
  "src/module.json",
  "src/module.ts",
  "src/scripts/api.ts",
  "src/scripts/applications/module-settings.ts",
  "src/scripts/constants.ts",
  "src/scripts/handlebars-helpers.ts",
  "src/scripts/hooks/index.ts",
  "src/scripts/hooks/init.ts",
  "src/scripts/hooks/setup.ts",
  "src/scripts/lib/libwrapper-shim.ts",
  "src/scripts/logger.ts",
  "src/scripts/module-registry.ts",
  "src/scripts/settings.ts",
  "src/scripts/socket/handlers.ts",
  "src/scripts/socket/module-socket.ts",
  "src/scripts/socket/socketlib-proxy.ts",
  "src/scripts/wrappers.ts",
  "src/templates/module-settings.hbs",
  "tests/types/consumer.ts",
  "tsconfig.build.json",
  "tsconfig.declarations.json",
  "tsconfig.json",
  "tsconfig.validation.json",
  "typedoc.json",
  "vite.config.ts",
  "wiki/api.md",
  "wiki/development.md",
  "wiki/socketlib-migration.md",
]);

/** Reviewed upstream repository, reference, and Git blob SHAs for the tracked template files. */
export interface Baseline {
  schemaVersion: number;
  repository: string;
  ref: string;
  files: { path: string; gitBlobSha: string }[];
}

/**
 * Read the upstream baseline and verify its schema and reviewed file list.
 *
 * @param filename - Path to the baseline JSON file.
 */
export function readUpstreamBaseline(filename = path.join(PROJECT_ROOT, "upstream.json")) {
  const baseline: Baseline = JSON.parse(fs.readFileSync(filename, "utf8"));
  if (
    baseline.schemaVersion !== 1 ||
    baseline.repository !== UPSTREAM_REPOSITORY ||
    baseline.ref !== "main" ||
    !Array.isArray(baseline.files)
  ) {
    throw new Error("Unsupported upstream baseline.");
  }
  const seen = new Set();
  for (const file of baseline.files) {
    if (!ALLOWED_FILES.has(file.path) || seen.has(file.path) || !/^[a-f0-9]{40}$/u.test(file.gitBlobSha)) {
      throw new Error("Invalid or duplicate upstream file baseline: " + file.path);
    }
    seen.add(file.path);
  }
  if (seen.size !== ALLOWED_FILES.size)
    throw new Error("The upstream baseline must include the complete reviewed file allowlist.");
  return baseline;
}

/**
 * Compare the baseline's Git blob SHAs with the upstream files on GitHub.
 *
 * @param options - Reviewed baseline and an optional fetch implementation.
 * @returns An unchanged, changed, or removed status for each baseline file.
 */
export async function compareUpstream({ baseline = readUpstreamBaseline(), fetchImplementation = fetch } = {}) {
  const token = process.env.GITHUB_TOKEN;
  const headers = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "foundryvtt-module-template-upstream-check",
    ...(token ? { Authorization: "Bearer " + token } : {}),
  };
  const results = [];
  for (const file of baseline.files) {
    if (!ALLOWED_FILES.has(file.path) || baseline.repository !== UPSTREAM_REPOSITORY || baseline.ref !== "main") {
      throw new Error("Upstream request is outside the approved file allowlist.");
    }
    const encodedPath = file.path.split("/").map(encodeURIComponent).join("/");
    const url = "https://api.github.com/repos/" + UPSTREAM_REPOSITORY + "/contents/" + encodedPath + "?ref=main";
    const response = await fetchImplementation(url, {
      headers,
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    if (response.status === 404) {
      results.push({ path: file.path, status: "removed", previous: file.gitBlobSha });
      continue;
    }
    if (!response.ok) throw new Error("GitHub returned HTTP " + response.status + " for " + file.path + ".");
    const current = (await response.json()) as { type?: string; path?: string; sha?: string };
    if (current.type !== "file" || current.path !== file.path || !/^[a-f0-9]{40}$/u.test(current.sha ?? "")) {
      throw new Error("Unexpected GitHub file response for " + file.path + ".");
    }
    results.push({
      path: file.path,
      status: current.sha === file.gitBlobSha ? "unchanged" : "changed",
      previous: file.gitBlobSha,
      current: current.sha,
      url: "https://github.com/" + UPSTREAM_REPOSITORY + "/blob/main/" + encodedPath,
    });
  }
  return results;
}

async function main() {
  const { values } = parseArgs({
    options: {
      offline: { type: "boolean", default: false },
      json: { type: "boolean", default: false },
    },
  });
  const baseline = readUpstreamBaseline();
  if (values.offline) {
    console.log("Validated " + baseline.files.length + " upstream file baselines without network access.");
    return;
  }
  const results = await compareUpstream({ baseline });
  if (values.json) console.log(JSON.stringify(results, null, 2));
  else {
    console.log("Manual source-file comparison against " + UPSTREAM_REPOSITORY + " (main):");
    for (const item of results) console.log(item.status.padEnd(10) + " " + item.path);
    console.log("No local files were modified. Review changed files before updating the baseline.");
  }
  if (results.some((item) => item.status !== "unchanged")) process.exitCode = 2;
}

if (isMain(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
