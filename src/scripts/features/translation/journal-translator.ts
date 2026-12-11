/**
 * Translate journal entries, either in place or into a new journal.
 * @module
 */

import { translationKey } from "../../constants.ts";
import { logger } from "../../logger.ts";
import { hasTranslatableText } from "./html-text.ts";
import { determineFolder } from "./folders.ts";
import { determineNewName } from "./naming.ts";
import type { TranslationSettings } from "./settings.ts";
import { delay } from "./timing.ts";
import { rememberTranslation } from "./translation-map.ts";
import { notifyNothingToTranslate, runTranslation, translateWithSettings } from "./translation-run.ts";
import type { Translator } from "./translator.ts";

/** Pause between two journal pages, in milliseconds, to stay inside the DeepL rate limits. */
const PAGE_SPACING_MS = 5000;

function getPageContent(page: JournalEntryPage) {
  const content = page.text?.content;
  return typeof content === "string" ? content : "";
}

function hasText(page: JournalEntryPage) {
  return hasTranslatableText(getPageContent(page));
}

/** Report whether at least one page of the entry has text to translate. */
function hasTranslatablePages(entry: JournalEntry) {
  return [...entry.pages].some((page) => hasText(page));
}

function notify(key: string, documentName: string) {
  ui.notifications?.info(game.i18n.format(translationKey(key), { document: documentName }));
}

/** Copy a journal source without the fields that identify the original document. */
function entryCreateSource(entry: JournalEntry) {
  const source: Partial<JournalEntry["_source"]> = foundry.utils.deepClone(entry.toObject());
  delete source._id;
  delete source._stats;
  return source;
}

/** Copy a page source without the fields that identify the original page. */
function pageCreateSource(page: JournalEntryPage) {
  const source: Partial<JournalEntryPage["_source"]> = foundry.utils.deepClone(page.toObject());
  delete source._id;
  return source;
}

/**
 * Pair the pages of the original entry with the pages of its translation. The
 * created entry keeps the order and the `sort` values of the pages it was
 * created with, so the two collections list the same pages in the same order.
 * @param entry Original journal entry.
 * @param translated Translated journal entry.
 * @returns Original page id to translated page id, empty when the two entries do not match.
 */
function pagePairs(entry: JournalEntry, translated: JournalEntry) {
  const originals = [...entry.pages];
  const copies = [...translated.pages];
  if (originals.length !== copies.length) return {};
  const pairs: Record<string, string> = {};
  for (const [index, page] of originals.entries()) {
    const copy = copies[index];
    if (page.id && copy?.id) pairs[page.id] = copy.id;
  }
  return pairs;
}

/** Translate the journal entry opened in a sheet. */
export class JournalEntryTranslator implements Translator<JournalEntry> {
  /**
   * Translate the entry in place or into a new journal, without touching the UI.
   * @param documentToTranslate Journal entry to translate.
   * @param settings Preferences of the translation run.
   * @returns The translated entry, or null when no page has text.
   */
  async translate(documentToTranslate: JournalEntry, settings: TranslationSettings): Promise<JournalEntry | null> {
    if (!hasTranslatablePages(documentToTranslate)) return null;
    if (settings.inPlace) {
      await this.translateInPlace(documentToTranslate, settings);
      return documentToTranslate;
    }
    return this.translateToNewEntry(documentToTranslate, settings);
  }

  /** Translate the entry in place or into a new journal, reporting failures in a dialog. */
  async translateButton(documentToTranslate: JournalEntry): Promise<void> {
    if (!hasTranslatablePages(documentToTranslate)) {
      notifyNothingToTranslate(documentToTranslate.name);
      return;
    }
    await runTranslation("Translating a journal entry failed.", async (settings) => {
      await this.translate(documentToTranslate, settings);
    });
  }

  private async translateInPlace(entry: JournalEntry, settings: TranslationSettings) {
    for (const page of entry.pages) {
      if (!hasText(page)) continue;
      const translation = await translateWithSettings(getPageContent(page), settings);
      const format = page.text?.format ?? CONST.JOURNAL_ENTRY_PAGE_FORMATS.HTML;
      await page.update({ text: { content: translation, format } });
    }
  }

  private async translateToNewEntry(entry: JournalEntry, settings: TranslationSettings): Promise<JournalEntry | null> {
    const translatablePages = new Set([...entry.pages].filter((page) => hasText(page)));
    notify("Translation.Notifications.Started", entry.name);
    const folder = await determineFolder(entry, settings);
    const name = await determineNewName(entry, settings);
    const pages: DeepPartial<JournalEntryPage["_source"]>[] = [];
    for (const page of entry.pages) {
      const source = pageCreateSource(page);
      if (!translatablePages.has(page)) {
        pages.push(source);
        continue;
      }
      notify("Translation.Notifications.WorkingOn", page.name);
      pages.push(await this.translatePage(page, source, settings));
      await delay(PAGE_SPACING_MS);
    }

    const source = entryCreateSource(entry);
    const created = await JournalEntry.createDocuments([{ ...source, name, folder: folder?.id ?? null, pages }]);
    const translated = created[0];
    logger.info(`Created the translated journal entry ${translated?.name ?? name}.`);
    if (translated) await rememberTranslation(entry, translated, settings.targetLanguage, pagePairs(entry, translated));
    return translated ?? null;
  }

  private async translatePage(
    page: JournalEntryPage,
    source: Partial<JournalEntryPage["_source"]>,
    settings: TranslationSettings,
  ): Promise<DeepPartial<JournalEntryPage["_source"]>> {
    const name = await determineNewName(page, settings);
    const translation = await translateWithSettings(getPageContent(page), settings);
    return {
      ...source,
      name,
      text: {
        ...source.text,
        content: translation,
        format: source.text?.format ?? CONST.JOURNAL_ENTRY_PAGE_FORMATS.HTML,
      },
    };
  }
}
