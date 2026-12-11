/**
 * Translate with the DeepL API.
 * @module
 */

import { translateText } from "../deepl-client.ts";
import { DEFAULT_FORMALITY, type Formality } from "../settings.ts";
import { isFallbackError, type TranslateRequest, type TranslationProvider } from "./provider.ts";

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
  #glossaryId: string;

  /**
   * Create the engine.
   * @param options Authentication key, proxy prefix, requested formality, and glossary.
   */
  constructor({
    token = "",
    proxyUrl = "",
    formality = DEFAULT_FORMALITY,
    glossaryId = "",
  }: { token?: string; proxyUrl?: string; formality?: Formality; glossaryId?: string } = {}) {
    this.#token = token;
    this.#proxyUrl = proxyUrl;
    this.#formality = formality;
    this.#glossaryId = glossaryId;
  }

  /** DeepL needs an authentication key, so an empty token keeps it out of the chain. */
  isReady() {
    return this.#token.trim().length > 0;
  }

  /**
   * Report whether a failure hands the request to the next engine.
   * A rejected glossary belongs to the configuration, so it stops the run
   * instead of silently translating without the glossary.
   * @param error Failure raised by the request.
   */
  shouldFallback(error: unknown) {
    return isFallbackError(error);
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
      glossaryId: this.#glossaryId,
      proxyUrl: this.#proxyUrl,
    });
  }
}
