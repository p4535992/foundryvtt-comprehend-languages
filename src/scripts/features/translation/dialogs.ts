/**
 * Show the translation result, confirmation, and failure dialogs.
 * @module
 */

import type { DialogV2Configuration } from "@client/applications/api/_module.mjs";
import { MODULE_ID, translationKey } from "../../constants.ts";
import {
  DailyLimitError,
  GlossaryError,
  InvalidTokenError,
  NoProviderEnabledError,
  ProviderUnavailableError,
  QuotaExceededError,
  TooManyRequestsError,
} from "./errors.ts";

/** Open a dialog. The Foundry API is resolved lazily so the module can be imported before Foundry boots. */
function openDialog(configuration: DeepPartial<DialogV2Configuration>) {
  const { DialogV2 } = foundry.applications.api;
  void new DialogV2(configuration).render({ force: true });
}

function closeButton() {
  return {
    action: "close",
    label: translationKey("Translation.Dialogs.Error.Close"),
    default: true,
  };
}

/** Explain a translation failure with the localized message for its cause. */
export function describeTranslationError(error: unknown) {
  if (error instanceof QuotaExceededError)
    return game.i18n.localize(translationKey("Translation.Errors.QuotaExceeded"));
  if (error instanceof DailyLimitError) return game.i18n.localize(translationKey("Translation.Errors.DailyLimit"));
  if (error instanceof InvalidTokenError) return game.i18n.localize(translationKey("Translation.Errors.InvalidToken"));
  if (error instanceof GlossaryError) return game.i18n.localize(translationKey("Translation.Errors.Glossary"));
  if (error instanceof NoProviderEnabledError) {
    return game.i18n.localize(translationKey("Translation.Errors.NoProvider"));
  }
  if (error instanceof ProviderUnavailableError) {
    return game.i18n.localize(translationKey("Translation.Errors.ProviderUnavailable"));
  }
  if (error instanceof TooManyRequestsError) {
    return game.i18n.localize(translationKey("Translation.Errors.TooManyRequests"));
  }
  return game.i18n.localize(translationKey("Translation.Errors.Unknown"));
}

/** Tell the user that the DeepL token is missing. */
export function showTokenMissingDialog() {
  const content = game.i18n.localize(translationKey("Translation.Dialogs.TokenMissing.Content"));
  openDialog({
    window: { title: translationKey("Translation.Dialogs.TokenMissing.Title") },
    content: `<p>${content}</p>`,
    buttons: [closeButton()],
    modal: true,
  });
}

/** Tell the user that no provider is enabled, so the translation cannot run. */
export function showNoProviderDialog() {
  const content = game.i18n.localize(translationKey("Translation.Dialogs.NoProvider.Content"));
  openDialog({
    window: { title: translationKey("Translation.Dialogs.NoProvider.Title") },
    content: `<p>${content}</p>`,
    buttons: [closeButton()],
    modal: true,
  });
}

/** Show a translated selection in a read-only dialog. */
export function showTranslationDialog(translatedText: string) {
  openDialog({
    window: { title: translationKey("Translation.Dialogs.Selection.Title") },
    // The selection is translated as HTML, so it is inserted without an extra paragraph.
    content: `<div class="${MODULE_ID}-translation">${translatedText}</div>`,
    buttons: [{ action: "close", label: translationKey("Translation.Dialogs.Selection.Close"), default: true }],
  });
}

/** Report a translation failure without hiding its cause. */
export function showErrorDialog(message: string) {
  openDialog({
    window: { title: translationKey("Translation.Dialogs.Error.Title") },
    content: `<p>${message}</p>`,
    buttons: [closeButton()],
    modal: true,
  });
}
