/**
 * Translate with a LibreTranslate endpoint, which may be a local server.
 * @module
 */

import { InvalidTokenError, TooManyRequestsError, TranslationError } from "../errors.ts";
import { fetchOrUnavailable } from "../network.ts";
import { isFallbackError, type TranslateRequest, type TranslationProvider } from "./provider.ts";

/** Endpoint used when the setting is empty. */
export const LIBRETRANSLATE_DEFAULT_ENDPOINT = "http://localhost:5000/translate";
/** Longest text sent in one LibreTranslate request, in characters. */
export const LIBRETRANSLATE_MAX_CHUNK = 4000;

/** Response body returned by the LibreTranslate endpoint. */
interface LibreTranslateResponse {
  translatedText?: string;
  error?: string;
}

/**
 * LibreTranslate translation engine.
 * It accepts an HTML fragment, so the pipeline protects the Foundry syntax and
 * sends the markup unchanged.
 */
export class LibreTranslateProvider implements TranslationProvider {
  readonly id = "libretranslate" as const;
  readonly supportsNativeHtml = true;
  readonly maxChunkLength = LIBRETRANSLATE_MAX_CHUNK;
  #endpoint: string;
  #token: string;

  /**
   * Create the engine.
   * @param options Endpoint URL and optional API key.
   */
  constructor({ endpoint = "", token = "" }: { endpoint?: string; token?: string } = {}) {
    this.#endpoint = endpoint.trim() || LIBRETRANSLATE_DEFAULT_ENDPOINT;
    this.#token = token.trim();
  }

  /** The endpoint always has a value, because the default one replaces an empty setting. */
  isReady() {
    return this.#endpoint.length > 0;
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
  async translate(request: TranslateRequest): Promise<string> {
    const body: Record<string, string> = {
      q: request.text,
      source: request.sourceLang && request.sourceLang !== "auto" ? request.sourceLang : "auto",
      target: request.targetLang,
      format: request.isHtml ? "html" : "text",
    };
    if (this.#token) body.api_key = this.#token;

    const response = await fetchOrUnavailable("LibreTranslate", this.#endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (response.status === 429) throw new TooManyRequestsError();
    if (response.status === 401 || response.status === 403) throw new InvalidTokenError();
    if (!response.ok) throw new TranslationError(`LibreTranslate answered with the status ${response.status}.`);

    const payload = (await response.json()) as LibreTranslateResponse;
    if (typeof payload.translatedText !== "string") {
      throw new TranslationError(payload.error ?? "The LibreTranslate response did not contain a translation.");
    }
    return payload.translatedText;
  }
}
