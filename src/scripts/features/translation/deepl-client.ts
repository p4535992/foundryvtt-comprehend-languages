/**
 * Call the DeepL translation API through a CORS proxy.
 * @module
 */

import {
  GlossaryError,
  InvalidTokenError,
  QuotaExceededError,
  TooManyRequestsError,
  TranslationError,
} from "./errors.ts";
import { DEFAULT_FORMALITY, type Formality } from "./settings.ts";
import { fetchOrUnavailable } from "./network.ts";
import { delay } from "./timing.ts";

/**
 * Proxy that adds the CORS headers DeepL does not send to browser clients.
 * The request carries the API key, the source text, and the response.
 */
export const DEEPL_PROXY_URL = "https://deepl-api-proxy.stbaf.de/v2/translate?";
/** First backoff delay used after a rate-limit response, in milliseconds. */
export const RETRY_BASE_MS = 100;
/** Number of retries allowed for a rate-limited request. */
export const MAX_RETRIES = 5;

/** Response body returned by the DeepL translate endpoint. */
interface DeepLTranslation {
  translations: { text: string }[];
}

/** Optional parameters of a DeepL request. */
export interface DeepLRequestOptions {
  /** Source language code, or `auto` to let DeepL detect it. */
  sourceLang?: string;
  /** Requested formality. */
  formality?: Formality;
  /** Whether the text is an HTML fragment. */
  isHtml?: boolean;
  /** DeepL glossary applied to the translation, empty for none. */
  glossaryId?: string;
  /** Proxy prefix used instead of {@link DEEPL_PROXY_URL}. */
  proxyUrl?: string;
}

/**
 * Build the request URL from the configured proxy and the query parameters.
 * @param proxyUrl Configured proxy prefix, empty for the default proxy.
 * @param query Parameters of the request.
 */
function requestUrl(proxyUrl: string, query: URLSearchParams) {
  const endpoint = proxyUrl.trim() || DEEPL_PROXY_URL;
  return `${endpoint}${endpoint.includes("?") ? "" : "?"}${query}`;
}

/**
 * Send one DeepL request and map its failures to typed errors.
 * @param text Text or HTML fragment to translate.
 * @param token DeepL authentication key.
 * @param targetLanguage DeepL target language code.
 * @param options Source language, formality, glossary, format, and proxy.
 */
async function requestDeepL(
  text: string,
  token: string,
  targetLanguage: string,
  {
    sourceLang = "EN",
    formality = DEFAULT_FORMALITY,
    isHtml = true,
    glossaryId = "",
    proxyUrl = "",
  }: DeepLRequestOptions,
): Promise<string> {
  const glossary = glossaryId.trim();
  const query = new URLSearchParams({ text, target_lang: targetLanguage });
  if (sourceLang && sourceLang.toLowerCase() !== "auto") query.set("source_lang", sourceLang.toUpperCase());
  if (isHtml) query.set("tag_handling", "html");
  query.set("formality", formality);
  // The glossary must hold a dictionary for the language pair of the request.
  if (glossary) query.set("glossary_id", glossary);

  const response = await fetchOrUnavailable("DeepL", requestUrl(proxyUrl, query), {
    method: "GET",
    headers: { Authorization: `DeepL-Auth-Key ${token}` },
  });

  if (response.ok) {
    const translation = (await response.json()) as DeepLTranslation;
    const translated = translation.translations?.[0]?.text;
    if (typeof translated !== "string") throw new TranslationError("The DeepL response did not contain a translation.");
    return translated;
  }
  if (response.status === 429) throw new TooManyRequestsError();
  if (response.status === 456) throw new QuotaExceededError();
  if (response.status === 401 || response.status === 403) throw new InvalidTokenError();
  if (response.status === 400 && glossary) throw new GlossaryError();
  throw new TranslationError("Unknown Error");
}

/**
 * Translate one fragment with DeepL, retrying a rate-limited request.
 * @param text Text or HTML fragment to translate.
 * @param token DeepL authentication key.
 * @param targetLanguage DeepL target language code.
 * @param options Source language, formality, glossary, format, and proxy.
 */
export async function translateText(
  text: string,
  token: string,
  targetLanguage: string,
  options: DeepLRequestOptions = {},
): Promise<string> {
  let wait = RETRY_BASE_MS;
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await requestDeepL(text, token, targetLanguage, options);
    } catch (error) {
      if (!(error instanceof TooManyRequestsError) || attempt >= MAX_RETRIES) throw error;
      await delay(wait);
      wait *= 2;
    }
  }
}
