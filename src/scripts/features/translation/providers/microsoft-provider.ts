/**
 * Translate with the Microsoft Translator API.
 * @module
 */

import { translateText } from "../microsoft-client.ts";
import { isFallbackError, type TranslateRequest, type TranslationProvider } from "./provider.ts";

/** Longest text sent in one Microsoft Translator request, in characters. */
export const MICROSOFT_MAX_CHUNK = 5000;

/**
 * Microsoft Translator engine.
 * It accepts an HTML fragment, so the pipeline protects the Foundry syntax and
 * sends the markup unchanged.
 */
export class MicrosoftProvider implements TranslationProvider {
  readonly id = "microsoft" as const;
  readonly supportsNativeHtml = true;
  readonly maxChunkLength = MICROSOFT_MAX_CHUNK;
  #token: string;
  #region: string;
  #proxyUrl: string;

  /**
   * Create the engine.
   * @param options Azure subscription key, region of the resource, and endpoint prefix.
   */
  constructor({ token = "", region = "", proxyUrl = "" }: { token?: string; region?: string; proxyUrl?: string } = {}) {
    this.#token = token;
    this.#region = region;
    this.#proxyUrl = proxyUrl;
  }

  /** Microsoft needs an Azure key, so an empty token keeps it out of the chain. */
  isReady() {
    return this.#token.trim().length > 0;
  }

  /**
   * Report whether a failure hands the request to the next engine.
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
      isHtml: request.isHtml ?? true,
      region: this.#region,
      proxyUrl: this.#proxyUrl,
    });
  }
}
