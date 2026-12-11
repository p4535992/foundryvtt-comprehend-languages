/**
 * Translate with the public MyMemory API, which needs no account.
 * @module
 */

import { DailyLimitError, TooManyRequestsError, TranslationError } from "../errors.ts";
import { fetchOrUnavailable } from "../network.ts";
import { isFallbackError, type TranslateRequest, type TranslationProvider } from "./provider.ts";

/** Public MyMemory endpoint. */
export const MYMEMORY_ENDPOINT = "https://api.mymemory.translated.net/get";
/** Longest text sent in one MyMemory request, in characters. */
export const MYMEMORY_MAX_CHUNK = 450;
/** Source language used when the request asks for automatic detection. */
export const MYMEMORY_FALLBACK_SOURCE = "en";

/** Response body returned by the MyMemory endpoint. */
interface MyMemoryResponse {
  responseData?: { translatedText?: string };
  responseDetails?: string;
  responseStatus?: number | string;
}

/** Decode the entities MyMemory writes into its plain-text answer. */
function decodeEntities(text: string) {
  return text
    .replace(/&lt;/giu, "<")
    .replace(/&gt;/giu, ">")
    .replace(/&quot;/giu, '"')
    .replace(/&#39;/giu, "'")
    .replace(/&amp;/giu, "&");
}

/**
 * MyMemory translation engine.
 * It accepts plain text only, so the pipeline translates the text nodes of an
 * HTML fragment instead of the markup.
 */
export class MyMemoryProvider implements TranslationProvider {
  readonly id = "mymemory" as const;
  readonly supportsNativeHtml = false;
  readonly maxChunkLength = MYMEMORY_MAX_CHUNK;
  #email: string;

  /**
   * Create the engine.
   * @param options Optional e-mail address that extends the free daily quota.
   */
  constructor({ email = "" }: { email?: string } = {}) {
    this.#email = email;
  }

  /** MyMemory needs no account, so it is always ready. */
  isReady() {
    return true;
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
   * @param request Text and languages of the request.
   */
  async translate(request: TranslateRequest): Promise<string> {
    const source = request.sourceLang && request.sourceLang !== "auto" ? request.sourceLang : MYMEMORY_FALLBACK_SOURCE;
    const query = new URLSearchParams({ q: request.text, langpair: `${source}|${request.targetLang}` });
    if (this.#email) query.set("de", this.#email);

    const response = await fetchOrUnavailable("MyMemory", `${MYMEMORY_ENDPOINT}?${query}`);
    if (response.status === 429) throw new TooManyRequestsError();
    if (!response.ok) throw new TranslationError(`MyMemory answered with the status ${response.status}.`);

    const body = (await response.json()) as MyMemoryResponse;
    const status = String(body.responseStatus ?? "");
    if (status === "429" || status === "403") throw new TooManyRequestsError();
    if (status !== "200") throw new TranslationError(`MyMemory answered with the status ${status || "unknown"}.`);

    const translated = body.responseData?.translatedText;
    if (typeof translated !== "string" || !translated.trim()) {
      throw new TranslationError("The MyMemory response did not contain a translation.");
    }
    if (/MYMEMORY WARNING/iu.test(translated) || /MYMEMORY WARNING/iu.test(body.responseDetails ?? "")) {
      throw new DailyLimitError();
    }
    return decodeEntities(translated);
  }
}
