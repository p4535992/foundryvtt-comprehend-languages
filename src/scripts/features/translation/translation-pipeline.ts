/**
 * Translate a document with the configured provider while keeping the Foundry
 * markup, links, and inline rolls intact.
 * @module
 */

import { logger } from "../../logger.ts";
import { splitIntoChunks } from "./chunker.ts";
import { protectFoundrySyntax, restoreFoundrySyntax, translateHtmlTextNodes } from "./foundry-sanitizer.ts";
import { escapeHtml, hasTranslatableText, htmlToPlainText, splitAtParagraphs } from "./html-text.ts";
import { createProvider } from "./providers/provider-factory.ts";
import type { TranslationProvider } from "./providers/provider.ts";
import type { TranslationSettings } from "./settings.ts";
import { delay } from "./timing.ts";

/** Pause between two provider requests, in milliseconds. */
export const REQUEST_SPACING_MS = 500;

/** Wait before the next request of a run, so a provider is not flooded. */
function createPacer(spacingMs = REQUEST_SPACING_MS) {
  let started = false;
  return async () => {
    if (started) await delay(spacingMs);
    started = true;
  };
}

/**
 * Translate a text in as many requests as its length requires.
 * @param text Plain text to translate.
 * @param provider Engine of the run.
 * @param settings Preferences of the run.
 * @param pace Waiter called before every request.
 */
async function translateChunks(
  text: string,
  provider: TranslationProvider,
  settings: TranslationSettings,
  pace: () => Promise<void>,
) {
  const chunks = splitIntoChunks(text, provider.maxChunkLength)
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.length > 0);
  const translated: string[] = [];
  for (const chunk of chunks) {
    await pace();
    translated.push(
      await provider.translate({
        text: chunk,
        sourceLang: settings.sourceLanguage,
        targetLang: settings.targetLanguage,
        isHtml: false,
      }),
    );
  }
  return translated.join(" ");
}

/**
 * Translate the markup of a provider that accepts HTML, one paragraph at a time.
 * A paragraph longer than the request limit is translated through its text nodes,
 * because cutting HTML at a fixed length would break its tags.
 * @param html Protected HTML fragment to translate.
 * @param provider Engine of the run.
 * @param settings Preferences of the run.
 * @param pace Waiter called before every request.
 */
async function translateMarkup(
  html: string,
  provider: TranslationProvider,
  settings: TranslationSettings,
  pace: () => Promise<void>,
) {
  const output: string[] = [];
  for (const part of splitAtParagraphs(html)) {
    if (!hasTranslatableText(part)) {
      output.push(part);
      continue;
    }
    if (part.length <= provider.maxChunkLength) {
      await pace();
      output.push(
        await provider.translate({
          text: part,
          sourceLang: settings.sourceLanguage,
          targetLang: settings.targetLanguage,
          isHtml: true,
        }),
      );
      continue;
    }
    output.push(await translateHtmlTextNodes(part, (text) => translateChunks(text, provider, settings, pace)));
  }
  return output.join("");
}

/**
 * Translate an HTML fragment with the configured provider.
 * The Foundry links and inline rolls are protected before the request and
 * restored afterwards, and the markup is kept unless the user turned it off.
 * @param html HTML fragment to translate.
 * @param settings Preferences of the current translation run.
 */
export async function translateHtml(html: string, settings: TranslationSettings): Promise<string> {
  if (!hasTranslatableText(html)) return html;
  const provider = createProvider(settings);
  const pace = createPacer();

  if (!settings.preserveHtml) {
    const text = htmlToPlainText(html);
    if (!text) return html;
    const translated = await translateChunks(text, provider, settings, pace);
    return translated
      .split(/\n{2,}/u)
      .map((paragraph) => `<p>${escapeHtml(paragraph.trim())}</p>`)
      .join("");
  }

  const { text: protectedHtml, tokens } = protectFoundrySyntax(html);
  const translated = provider.supportsNativeHtml
    ? await translateMarkup(protectedHtml, provider, settings, pace)
    : await translateHtmlTextNodes(protectedHtml, (text) => translateChunks(text, provider, settings, pace));

  const restored = restoreFoundrySyntax(translated, tokens);
  if (restored.missing.length > 0) {
    logger.warn(`The translation provider dropped ${restored.missing.length} protected Foundry expression(s).`);
  }
  return restored.text;
}

/**
 * Translate a plain text, such as a document or folder name.
 * @param text Text to translate.
 * @param settings Preferences of the current translation run.
 */
export async function translatePlainText(text: string, settings: TranslationSettings): Promise<string> {
  if (!text.trim()) return text;
  return translateChunks(text, createProvider(settings), settings, createPacer());
}
