/**
 * Add the translate control to document sheets and register the selection keybinding.
 * @module
 */

import type { ApplicationHeaderControlsEntry } from "@client/applications/_types.mjs";
import { MODULE_ID, translationKey } from "../../constants.ts";
import { logger } from "../../logger.ts";
import { ActorTranslator } from "./actor-translator.ts";
import { JournalEntryTranslator } from "./journal-translator.ts";
import { ItemTranslator } from "./item-translator.ts";
import { SelectionTranslator } from "./selection-translator.ts";

/** Action name of the translate control added to the sheet header. */
const TRANSLATE_ACTION = "comprehendLanguagesTranslate";
/** Keybinding action that translates the current selection. */
const TRANSLATE_SELECTION_ACTION = "translate-highlighted-text";

interface DocumentApplication {
  document?: unknown;
}

function isTranslatableDocument(value: unknown): value is JournalEntry | Item | Actor {
  return value instanceof JournalEntry || value instanceof Item || value instanceof Actor;
}

async function translateDocument(documentToTranslate: JournalEntry | Item | Actor) {
  if (documentToTranslate instanceof JournalEntry) {
    await new JournalEntryTranslator().translateButton(documentToTranslate);
  } else if (documentToTranslate instanceof Item) {
    await new ItemTranslator().translateButton(documentToTranslate);
  } else {
    await new ActorTranslator().translateButton(documentToTranslate);
  }
}

/**
 * Add the translate control to the journal, item, and actor sheets.
 * ApplicationV2 header controls are icon buttons, so the control shows the
 * localized label as its tooltip.
 */
export function registerTranslationHeaderControls() {
  Hooks.on("getHeaderControlsApplicationV2", (app: DocumentApplication, controls: ApplicationHeaderControlsEntry[]) => {
    if (!game.user?.isGM) return;
    const documentToTranslate = app?.document;
    if (!isTranslatableDocument(documentToTranslate)) return;
    if (controls.some((control) => control.action === TRANSLATE_ACTION)) return;
    controls.push({
      action: TRANSLATE_ACTION,
      icon: "fa-solid fa-language",
      label: translationKey("Translation.HeaderControl.Label"),
      visible: true,
      onClick: () => {
        void translateDocument(documentToTranslate).catch((error) => {
          logger.error("Translating the document failed.", error);
        });
      },
    });
  });
}

/** Register the keybinding that translates the current text selection. */
export function registerTranslationKeybinding() {
  game.keybindings.register(MODULE_ID, TRANSLATE_SELECTION_ACTION, {
    name: translationKey("Translation.Keybinding.Name"),
    hint: translationKey("Translation.Keybinding.Hint"),
    editable: [{ key: "KeyT", modifiers: ["Alt"] }],
    onDown: () => {
      void SelectionTranslator.translateSelectedText();
      return true;
    },
  });
}
