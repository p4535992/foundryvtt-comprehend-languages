/**
 * Translate the text currently selected in the page.
 * @module
 */

import { showTranslationDialog } from "./dialogs.ts";
import { runTranslation, translateWithSettings } from "./translation-run.ts";

/** Translate a text selection and show the result in a dialog. */
export class SelectionTranslator {
  /** Translate the current selection without persisting it. */
  static async translateSelectedText(): Promise<void> {
    const selectedText = window.getSelection()?.toString() ?? "";
    if (!selectedText.trim()) return;

    await runTranslation("Translating the selected text failed.", async (settings) => {
      showTranslationDialog(await translateWithSettings(selectedText, settings));
    });
  }
}
