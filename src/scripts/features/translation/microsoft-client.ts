/**
 * Call the Microsoft Translator text API.
 * @module
 */

import { InvalidTokenError, QuotaExceededError, TooManyRequestsError, TranslationError } from "./errors.ts";
import { fetchOrUnavailable } from "./network.ts";
import { delay } from "./timing.ts";

/** Endpoint of the Microsoft Translator text API. */
export const MICROSOFT_ENDPOINT = "https://api.cognitive.microsofttranslator.com/translate";
/** Version of the Microsoft Translator API used by the module. */
export const MICROSOFT_API_VERSION = "3.0";
/** First backoff delay used after a rate-limit response, in milliseconds. */
export const MICROSOFT_RETRY_BASE_MS = 100;
/** Number of retries allowed for a rate-limited request. */
export const MICROSOFT_MAX_RETRIES = 5;
/** Message reported when the monthly quota of the Azure resource is exhausted. */
export const MICROSOFT_QUOTA_MESSAGE =
  "You have exceeded the monthly quota of your Microsoft Translator resource. For more information, check the resource in the Azure portal.";

/**
 * Language codes of the module that Microsoft spells differently.
 * The stored codes are the DeepL ones, which are upper case and use `ZH` for
 * Chinese, while Microsoft wants lower case and `zh-Hans`.
 */
const MICROSOFT_LANGUAGE_CODES: Record<string, string> = { ZH: "zh-Hans" };

/** Response body returned by the Microsoft translate endpoint. */
interface MicrosoftTranslation {
  translations?: { text?: string; to?: string }[];
}

/** Error body returned by the Microsoft translate endpoint. */
interface MicrosoftFailure {
  error?: { code?: number | string };
}

/** Optional parameters of a Microsoft Translator request. */
export interface MicrosoftRequestOptions {
  /** Source language code, or `auto` to let Microsoft detect it. */
  sourceLang?: string;
  /** Whether the text is an HTML fragment. */
  isHtml?: boolean;
  /** Region of the Azure resource, required by a regional or multi-service key. */
  region?: string;
  /** Endpoint prefix used instead of {@link MICROSOFT_ENDPOINT}. */
  proxyUrl?: string;
}

/**
 * Convert a stored language code to the code Microsoft expects.
 * @param code Language code stored in the settings.
 */
export function microsoftLanguage(code: string) {
  const upper = code.trim().toUpperCase();
  return MICROSOFT_LANGUAGE_CODES[upper] ?? upper.toLowerCase();
}

/**
 * Build the request URL from the configured endpoint and the query parameters.
 * @param proxyUrl Configured endpoint prefix, empty for the Microsoft endpoint.
 * @param query Parameters of the request.
 */
function requestUrl(proxyUrl: string, query: URLSearchParams) {
  const endpoint = proxyUrl.trim() || MICROSOFT_ENDPOINT;
  return `${endpoint}${endpoint.includes("?") ? "" : "?"}${query}`;
}

/**
 * Read the error code of a rejected request.
 * The code tells a rejected key from an exhausted quota, which share the `403`
 * status.
 * @param response Rejected response.
 */
async function failureCode(response: Response) {
  try {
    const body = (await response.json()) as MicrosoftFailure;
    return String(body.error?.code ?? "");
  } catch {
    return "";
  }
}

/**
 * Send one Microsoft Translator request and map its failures to typed errors.
 * @param text Text or HTML fragment to translate.
 * @param token Azure subscription key of the resource.
 * @param targetLanguage Language code of the translation.
 * @param options Source language, format, region, and endpoint.
 */
async function requestMicrosoft(
  text: string,
  token: string,
  targetLanguage: string,
  { sourceLang = "auto", isHtml = true, region = "", proxyUrl = "" }: MicrosoftRequestOptions,
): Promise<string> {
  const query = new URLSearchParams({ "api-version": MICROSOFT_API_VERSION, to: microsoftLanguage(targetLanguage) });
  if (sourceLang && sourceLang.toLowerCase() !== "auto") query.set("from", microsoftLanguage(sourceLang));
  if (isHtml) query.set("textType", "html");

  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=UTF-8",
    "Ocp-Apim-Subscription-Key": token,
  };
  // A regional or multi-service key is rejected without the region of its resource.
  const subscriptionRegion = region.trim();
  if (subscriptionRegion) headers["Ocp-Apim-Subscription-Region"] = subscriptionRegion;

  const response = await fetchOrUnavailable("Microsoft Translator", requestUrl(proxyUrl, query), {
    method: "POST",
    headers,
    body: JSON.stringify([{ Text: text }]),
  });

  if (response.ok) {
    const translations = (await response.json()) as MicrosoftTranslation[];
    const translated = translations?.[0]?.translations?.[0]?.text;
    if (typeof translated !== "string") {
      throw new TranslationError("The Microsoft Translator response did not contain a translation.");
    }
    return translated;
  }
  if (response.status === 429) throw new TooManyRequestsError();
  if (response.status === 401) throw new InvalidTokenError();
  if (response.status === 403) {
    // The resource answers 403 both for a rejected key and for an exhausted quota.
    if ((await failureCode(response)) === "403001") throw new QuotaExceededError(MICROSOFT_QUOTA_MESSAGE);
    throw new InvalidTokenError();
  }
  throw new TranslationError(`Microsoft Translator answered with the status ${response.status}.`);
}

/**
 * Translate one fragment with Microsoft Translator, retrying a rate-limited
 * request.
 * @param text Text or HTML fragment to translate.
 * @param token Azure subscription key of the resource.
 * @param targetLanguage Language code of the translation.
 * @param options Source language, format, region, and endpoint.
 */
export async function translateText(
  text: string,
  token: string,
  targetLanguage: string,
  options: MicrosoftRequestOptions = {},
): Promise<string> {
  let wait = MICROSOFT_RETRY_BASE_MS;
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await requestMicrosoft(text, token, targetLanguage, options);
    } catch (error) {
      if (!(error instanceof TooManyRequestsError) || attempt >= MICROSOFT_MAX_RETRIES) throw error;
      await delay(wait);
      wait *= 2;
    }
  }
}
