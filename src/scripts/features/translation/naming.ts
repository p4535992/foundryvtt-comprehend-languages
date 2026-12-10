/**
 * Derive the name of a translated document.
 * @module
 */

import { translateText } from "./deepl-client.ts";
import { readTranslationSettings } from "./settings.ts";

/**
 * Return the translated name, or the language-prefixed original name.
 * Journal pages keep their own name unless document name translation is on.
 * @param documentToTranslate Document whose name is translated.
 */
export async function determineNewName(documentToTranslate: JournalEntry | JournalEntryPage | Item): Promise<string> {
  const { token, targetLanguage, translateDocumentNames } = readTranslationSettings();
  if (translateDocumentNames && token) {
    return translateText(documentToTranslate.name, token, targetLanguage);
  }
  if (documentToTranslate instanceof JournalEntryPage) return documentToTranslate.name;
  return `${targetLanguage}_${documentToTranslate.name}`;
}
