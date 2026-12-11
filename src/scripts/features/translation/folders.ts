/**
 * Resolve the folder that receives a translated document.
 * @module
 */

import { translatePlainText } from "./translation-pipeline.ts";
import type { TranslationSettings } from "./settings.ts";

/**
 * Return the translated folder, creating it when it does not exist yet.
 * @param documentToTranslate Document whose folder is resolved.
 * @param settings Preferences of the current translation run.
 */
export async function determineFolder(
  documentToTranslate: JournalEntry | Item | Actor,
  settings: TranslationSettings,
): Promise<Folder | null> {
  // Foundry types the foreign folder field with the base document model, while the
  // world collection resolves it to the client Folder at runtime.
  const parent = documentToTranslate.folder as Folder | null;
  if (!settings.separateFolder) return parent;
  if (!parent) return null;

  const name = settings.translateFolderName
    ? await translatePlainText(parent.name, settings)
    : `${parent.name}_${settings.targetLanguage}`;
  const folderType = parent.type;

  const existing = game.folders.find((folder) => folder.name === name && folder.type === folderType);
  if (existing) return existing;

  const created = await Folder.createDocuments([{ name, type: folderType }]);
  return created[0] ?? null;
}
