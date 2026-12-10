/**
 * Translate the text currently selected in the page.
 * @module
 */

import { logger } from "../../logger.ts";
import { translateHtml } from "./deepl-client.ts";
import { describeTranslationError, showErrorDialog, showTokenMissingDialog, showTranslationDialog } from "./dialogs.ts";
import { readTranslationSettings } from "./settings.ts";

/** Translate a text selection and show the result in a dialog. */
export class SelectionTranslator {
  /** Translate the current selection without persisting it. */
  static async translateSelectedText(): Promise<void> {
    const selectedText = window.getSelection()?.toString() ?? "";
    if (!selectedText.trim()) return;

    const settings = readTranslationSettings();
    if (!settings.token) {
      showTokenMissingDialog();
      return;
    }
    try {
      const translatedText = await translateHtml(
        selectedText,
        settings.token,
        settings.targetLanguage,
        settings.formality,
      );
      showTranslationDialog(translatedText);
    } catch (error) {
      logger.error("Translating the selected text failed.", error);
      showErrorDialog(describeTranslationError(error));
    }
  }
}
