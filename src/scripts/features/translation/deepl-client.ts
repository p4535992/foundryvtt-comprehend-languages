/**
 * Call the DeepL translation API through the CORS proxy and split long HTML.
 * @module
 */

import { InvalidTokenError, QuotaExceededError, TooManyRequestsError, TranslationError } from "./errors.ts";
import { DEFAULT_FORMALITY, type Formality } from "./settings.ts";
import { delay } from "./timing.ts";

/**
 * Proxy that adds the CORS headers DeepL does not send to browser clients.
 * The request carries the API key, the source text, and the response.
 */
export const DEEPL_PROXY_URL = "https://deepl-api-proxy.stbaf.de/v2/translate?";

/** Pause between two DeepL requests, in milliseconds. */
export const REQUEST_SPACING_MS = 500;
/** First backoff delay used after a rate-limit response, in milliseconds. */
export const RETRY_BASE_MS = 100;
/** Number of retries allowed for a rate-limited request. */
export const MAX_RETRIES = 5;

/** Document link types that moved to the `@UUID[...]` syntax. */
const LEGACY_LINK_TYPES = [
  "Scene",
  "Actor",
  "Item",
  "JournalEntry",
  "RollTable",
  "Cards",
  "Folder",
  "Playlist",
  "Compendium",
] as const;

/** Response body returned by the DeepL translate endpoint. */
interface DeepLTranslation {
  translations: { text: string }[];
}

/** Rewrite the legacy document link syntax into the `@UUID` form DeepL keeps intact. */
export function convertLegacyLinks(text: string) {
  let converted = text;
  for (const type of LEGACY_LINK_TYPES) converted = converted.replaceAll(`@${type}[`, `@UUID[${type}.`);
  return converted;
}

/**
 * Split an HTML string into its tags and the text between them.
 * @param inputHtml HTML fragment to split.
 */
export function splitHtml(inputHtml: string): string[] {
  const tagPositions: number[] = [];
  [...inputHtml].forEach((character, index) => {
    if (character === "<" || character === ">") tagPositions.push(index);
  });

  const openings: number[] = [];
  const closings: number[] = [];
  tagPositions.forEach((position, index) => {
    if (index % 2 === 0) openings.push(position);
    else closings.push(position);
  });

  const output: string[] = [];
  openings.forEach((start, index) => {
    const end = closings[index];
    const nextStart = openings[index + 1];
    output.push(inputHtml.slice(start, end + 1));
    const hasGap = !Number.isNaN(nextStart) && nextStart - end >= 2;
    if (hasGap) output.push(inputHtml.slice(end + 1, nextStart));
  });
  return output;
}

/**
 * Split an HTML string after every closing paragraph, keeping the delimiter.
 * @param inputHtml HTML fragment to split.
 */
export function splitAtParagraphs(inputHtml: string): string[] {
  return inputHtml
    .split("</p>")
    .filter((element) => element.length > 0)
    .map((element) => (element.startsWith("<p") ? `${element}</p>` : element));
}

/** Report whether an HTML fragment carries text besides its tags. */
export function hasTranslatableText(inputHtml: string) {
  return inputHtml.replace(/<[^>]*>/g, "").trim().length > 0;
}

/**
 * Translate one HTML fragment and map the DeepL failures to typed errors.
 * @param text HTML fragment to translate.
 * @param token DeepL authentication key.
 * @param targetLanguage DeepL target language code.
 * @param formality Requested formality.
 */
export async function translateText(
  text: string,
  token: string,
  targetLanguage: string,
  formality: Formality = DEFAULT_FORMALITY,
): Promise<string> {
  const query = new URLSearchParams({
    text: convertLegacyLinks(text),
    target_lang: targetLanguage,
    source_lang: "EN",
    tag_handling: "html",
    formality,
  });
  const response = await fetch(`${DEEPL_PROXY_URL}${query}`, {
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
  throw new TranslationError("Unknown Error");
}

async function translateWithRetry(
  text: string,
  token: string,
  targetLanguage: string,
  formality: Formality,
): Promise<string> {
  let wait = RETRY_BASE_MS;
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await translateText(text, token, targetLanguage, formality);
    } catch (error) {
      if (!(error instanceof TooManyRequestsError) || attempt >= MAX_RETRIES) throw error;
      await delay(wait);
      wait *= 2;
    }
  }
}

/**
 * Translate a long HTML document one paragraph at a time to stay inside the
 * DeepL request limits. Fragments without text are kept as they are.
 * @param longHtml HTML document to translate.
 * @param token DeepL authentication key.
 * @param targetLanguage DeepL target language code.
 * @param formality Requested formality.
 */
export async function translateHtml(
  longHtml: string,
  token: string,
  targetLanguage: string,
  formality: Formality = DEFAULT_FORMALITY,
): Promise<string> {
  const parts = splitAtParagraphs(longHtml);
  const translated: string[] = [];
  for (const [index, part] of parts.entries()) {
    translated.push(
      hasTranslatableText(part) ? await translateWithRetry(part, token, targetLanguage, formality) : part,
    );
    if (index < parts.length - 1) await delay(REQUEST_SPACING_MS);
  }
  return translated.join("");
}
