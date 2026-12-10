/**
 * Contract implemented by every document translator.
 * @module
 */

/** Translate the document opened in a sheet. */
export interface Translator<TDocument> {
  translateButton(documentToTranslate: TDocument): Promise<void>;
}
