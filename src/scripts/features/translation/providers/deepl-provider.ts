/**
 * Translate with the DeepL API.
 * @module
 */

import { translateText } from "../deepl-client.ts";
import { DEFAULT_FORMALITY, type Formality } from "../settings.ts";
import type { TranslateRequest, TranslationProvider } from "./provider.ts";

/** Longest text sent in one DeepL request, in characters. */
export const DEEPL_MAX_CHUNK = 4000;

/**
 * DeepL translation engine.
 * It accepts an HTML fragment, so the pipeline protects the Foundry syntax and
 * sends the markup unchanged.
 */
export class DeepLProvider implements TranslationProvider {
  readonly id = "deepl" as const;
  readonly supportsNativeHtml = true;
  readonly maxChunkLength = DEEPL_MAX_CHUNK;
  #token: string;
  #proxyUrl: string;
  #formality: Formality;

  /**
   * Create the engine.
   * @param options Authentication key, proxy prefix, and requested formality.
   */
  constructor({
    token = "",
    proxyUrl = "",
    formality = DEFAULT_FORMALITY,
  }: { token?: string; proxyUrl?: string; formality?: Formality } = {}) {
    this.#token = token;
    this.#proxyUrl = proxyUrl;
    this.#formality = formality;
  }

  /**
   * Translate one request.
   * @param request Text or HTML fragment and languages of the request.
   */
  translate(request: TranslateRequest): Promise<string> {
    return translateText(request.text, this.#token, request.targetLang, {
      sourceLang: request.sourceLang,
      formality: this.#formality,
      isHtml: request.isHtml ?? true,
      proxyUrl: this.#proxyUrl,
    });
  }
}
