/**
 * Contract implemented by every document translator.
 * @module
 */

import type { TranslationSettings } from "./settings.ts";

/** Translate a document from a sheet or from the module API. */
export interface Translator<TDocument> {
  /**
   * Translate the document opened in a sheet, reporting the outcome in the UI.
   * @param documentToTranslate Document opened in the sheet.
   */
  translateButton(documentToTranslate: TDocument): Promise<void>;

  /**
   * Translate a document with the given preferences, without touching the UI.
   * @param documentToTranslate Document to translate.
   * @param settings Preferences of the translation run.
   * @returns The translated document, or null when the document has nothing to translate.
   */
  translate(documentToTranslate: TDocument, settings: TranslationSettings): Promise<TDocument | null>;
}
