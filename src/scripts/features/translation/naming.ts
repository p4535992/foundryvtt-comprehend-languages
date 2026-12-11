/**
 * Derive the name of a translated document.
 * @module
 */

import { translatePlainText } from "./translation-pipeline.ts";
import type { TranslationSettings } from "./settings.ts";

/**
 * Return the translated name, or the original name followed by the language code.
 * The code stays at the end, so the copies of one language sort by the original
 * name next to the document they translate. Journal pages keep their own name
 * unless document name translation is on.
 * @param documentToTranslate Document whose name is translated.
 * @param settings Preferences of the current translation run.
 */
export async function determineNewName(
  documentToTranslate: JournalEntry | JournalEntryPage | Item | Actor,
  settings: TranslationSettings,
): Promise<string> {
  if (settings.translateDocumentNames) return translatePlainText(documentToTranslate.name, settings);
  if (documentToTranslate instanceof JournalEntryPage) return documentToTranslate.name;
  return `${documentToTranslate.name}_${settings.targetLanguage}`;
}
