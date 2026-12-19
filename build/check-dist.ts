import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { PROJECT_ROOT, getModuleDirectory, isMain, readManifest, reportError } from "./config.ts";
import { runPacks } from "./packs.ts";
import { collectModuleFiles, verifyModuleDirectory, verifyModuleFiles } from "./verify-package.ts";

/**
 * Verify the built distribution, compiling declared packs in a temporary directory for validation.
 *
 * @param options - Project root containing the manifest and distribution.
 * @returns The verified manifest and file count.
 */
export async function checkDistribution({ projectRoot = PROJECT_ROOT } = {}) {
  const built = getModuleDirectory("dist", projectRoot);
  if (!readManifest(projectRoot).packs?.length) return verifyModuleDirectory(built);

  const stage = await fs.mkdtemp(path.join(os.tmpdir(), "foundry-module-check-"));
  try {
    await runPacks({ action: "pack", projectRoot, outRoot: stage });
    const packsDirectory = path.join(getModuleDirectory(stage, projectRoot), "packs");
    return verifyModuleFiles(collectModuleFiles(built, { packsDirectory }));
  } finally {
    await fs.rm(stage, { recursive: true, force: true });
  }
}

if (isMain(import.meta.url)) {
  checkDistribution()
    .then(({ manifest, fileCount }) => console.log(`Verified ${manifest.id}: ${fileCount} distribution files.`))
    .catch(reportError);
}
