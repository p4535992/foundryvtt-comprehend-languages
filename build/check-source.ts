import fs from "node:fs/promises";
import path from "node:path";
import { PROJECT_ROOT, errorMessage, isMain, reportError } from "./config.ts";
import { parseLanguageSource, validateProjectIdentity } from "./identity.ts";

async function collectFiles(directory: string): Promise<string[]> {
  const files = [];
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`Source files must not be symbolic links: ${file}`);
    if (entry.isDirectory()) files.push(...(await collectFiles(file)));
    else if (entry.isFile()) files.push(file);
  }
  return files;
}

function requireCondition(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function isRelativePath(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    !path.posix.isAbsolute(value) &&
    !value.includes("\\") &&
    !value.split("/").includes("..") &&
    !value.includes(":")
  );
}

function validateTranslations(value: unknown, file: string, prefix = "") {
  requireCondition(value && typeof value === "object" && !Array.isArray(value), `${file}: expected an object`);
  for (const [key, child] of Object.entries(value)) {
    const current = prefix ? `${prefix}.${key}` : key;
    requireCondition(!["__proto__", "prototype", "constructor"].includes(key), `${file}: unsafe key ${current}`);
    if (typeof child === "string") continue;
    requireCondition(
      child && typeof child === "object" && !Array.isArray(child),
      `${file}: ${current} must be a string or object`,
    );
    validateTranslations(child, file, current);
  }
}

/** Check the module identity, source JSON and translations before packaging. */
export async function checkSource({ projectRoot = PROJECT_ROOT } = {}) {
  const { manifest } = await validateProjectIdentity({ projectRoot });
  const sourceRoot = path.join(projectRoot, "src");
  const sourceFiles = await collectFiles(sourceRoot);
  const rootFiles = [
    "package.json",
    "tsconfig.json",
    "tsconfig.build.json",
    "tsconfig.declarations.json",
    "tsconfig.validation.json",
    "typedoc.json",
    ".prettierrc.json",
    "foundryconfig.example.json",
    "upstream.json",
  ].map((file) => path.join(projectRoot, file));
  const existingRootFiles = [];
  for (const file of rootFiles) {
    try {
      await fs.access(file);
      existingRootFiles.push(file);
    } catch (error) {
      if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
    }
  }
  const jsonFiles = [...existingRootFiles, ...sourceFiles.filter((file) => file.endsWith(".json"))];
  for (const file of jsonFiles) {
    try {
      JSON.parse(await fs.readFile(file, "utf8"));
    } catch (error) {
      throw new Error(`Invalid JSON in ${path.relative(projectRoot, file)}: ${errorMessage(error)}`, { cause: error });
    }
  }

  requireCondition(manifest.esmodules?.includes("module.js"), "The manifest must load module.js.");
  requireCondition(manifest.styles?.includes("styles/module.css"), "The manifest must load styles/module.css.");
  requireCondition(
    Array.isArray(manifest.languages) && manifest.languages.length > 0,
    "Declare at least one language.",
  );

  const languageCodes = new Set();
  for (const language of manifest.languages) {
    const canonical = Intl.getCanonicalLocales(language.lang)[0];
    requireCondition(!languageCodes.has(canonical), `Duplicate language: ${canonical}`);
    languageCodes.add(canonical);
    requireCondition(
      isRelativePath(language.path) && language.path.startsWith("lang/"),
      "Translation paths must be relative paths under lang/.",
    );
    const bytes = await fs.readFile(path.join(sourceRoot, language.path));
    const translations = parseLanguageSource(bytes, { moduleId: manifest.id, filename: language.path });
    validateTranslations(translations, language.path);
  }
  requireCondition(languageCodes.has("en"), "The template must include its English source language.");

  return { moduleId: manifest.id, jsonFileCount: jsonFiles.length };
}

async function main() {
  const result = await checkSource();
  console.log(`Validated ${result.jsonFileCount} JSON files and the TypeScript module source contract.`);
}

if (isMain(import.meta.url)) void main().catch(reportError);
