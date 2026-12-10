/**
 * Translate journal entries, either in place or into a new journal.
 * @module
 */

import { translationKey } from "../../constants.ts";
import { logger } from "../../logger.ts";
import { translateHtml } from "./deepl-client.ts";
import { describeTranslationError, showErrorDialog, showTokenMissingDialog } from "./dialogs.ts";
import { determineFolder } from "./folders.ts";
import { determineNewName } from "./naming.ts";
import { readTranslationSettings, type TranslationSettings } from "./settings.ts";
import type { Translator } from "./translator.ts";

/** Pause between two journal pages, in milliseconds, to stay inside the DeepL rate limits. */
const PAGE_SPACING_MS = 5000;

function delay(milliseconds: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, milliseconds));
}

function getPageContent(page: JournalEntryPage) {
  const content = page.text?.content;
  return typeof content === "string" ? content : "";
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

/** Translate the journal entry opened in a sheet. */
export class JournalEntryTranslator implements Translator<JournalEntry> {
  /** Translate the entry in place or into a new journal, reporting failures in a dialog. */
  async translateButton(documentToTranslate: JournalEntry): Promise<void> {
    const settings = readTranslationSettings();
    if (!settings.token) {
      showTokenMissingDialog();
      return;
    }
    try {
      if (settings.inPlace) await this.translateInPlace(documentToTranslate, settings);
      else await this.translateToNewEntry(documentToTranslate, settings);
    } catch (error) {
      logger.error("Translating a journal entry failed.", error);
      showErrorDialog(describeTranslationError(error));
    }
  }

  private async translateInPlace(entry: JournalEntry, settings: TranslationSettings) {
    for (const page of entry.pages) {
      const content = getPageContent(page);
      if (!content) continue;
      const translation = await translateHtml(content, settings.token, settings.targetLanguage, settings.formality);
      const format = page.text?.format ?? CONST.JOURNAL_ENTRY_PAGE_FORMATS.HTML;
      await page.update({ text: { content: translation, format } });
    }
  }

  private async translateToNewEntry(entry: JournalEntry, settings: TranslationSettings) {
    notify("Translation.Notifications.Started", entry.name);
    const folder = await determineFolder(entry, settings.targetLanguage, settings.separateFolder);
    const name = await determineNewName(entry);
    const pages: DeepPartial<JournalEntryPage["_source"]>[] = [];
    for (const page of entry.pages) {
      notify("Translation.Notifications.WorkingOn", page.name);
      pages.push(await this.translatePage(page, settings));
      await delay(PAGE_SPACING_MS);
    }
    const source = entryCreateSource(entry);
    const created = await JournalEntry.createDocuments([{ ...source, name, folder: folder?.id ?? null, pages }]);
    logger.info(`Created the translated journal entry ${created[0]?.name ?? name}.`);
  }

  private async translatePage(
    page: JournalEntryPage,
    settings: TranslationSettings,
  ): Promise<DeepPartial<JournalEntryPage["_source"]>> {
    const source = pageCreateSource(page);
    const content = getPageContent(page);
    if (!content) return source;
    const translation = await translateHtml(content, settings.token, settings.targetLanguage, settings.formality);
    return {
      ...source,
      text: {
        ...source.text,
        content: translation,
        format: source.text?.format ?? CONST.JOURNAL_ENTRY_PAGE_FORMATS.HTML,
      },
    };
  }
}
