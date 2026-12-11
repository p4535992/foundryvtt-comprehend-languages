/**
 * Shared entry point of the translation actions.
 * @module
 */

import { translationKey } from "../../constants.ts";
import { logger } from "../../logger.ts";
import { describeTranslationError, showErrorDialog, showNoProviderDialog, showTokenMissingDialog } from "./dialogs.ts";
import { resetExhaustedProviders } from "./providers/chain-provider.ts";
import { hasUsableProvider } from "./providers/provider-factory.ts";
import { providerRequiresToken, providerToken } from "./providers/provider.ts";
import { readTranslationSettings, type TranslationSettings } from "./settings.ts";
import { translateHtml } from "./translation-pipeline.ts";

/** Reason a translation run cannot start. */
export type TranslationBlock = "token" | "provider";

/**
 * Report why a run cannot start, or null when it can.
 * A run needs the key of the selected provider, and at least one provider that
 * can receive a request.
 * @param settings Preferences of the current translation run.
 */
export function blockedReason(settings: TranslationSettings): TranslationBlock | null {
  const needsToken = !settings.providerChain && providerRequiresToken(settings.provider);
  if (needsToken && !providerToken(settings.provider, settings).trim()) return "token";
  return hasUsableProvider(settings) ? null : "provider";
}

/**
 * Tell the user that a document carries no text to translate.
 * @param documentName Name of the document that was about to be translated.
 */
export function notifyNothingToTranslate(documentName: string) {
  ui.notifications?.info(
    game.i18n.format(translationKey("Translation.Notifications.NothingToTranslate"), { document: documentName }),
  );
}

/**
 * Translate a text fragment with the preferences of the current run.
 * @param text HTML fragment to translate.
 * @param settings Preferences of the current translation run.
 */
export function translateWithSettings(text: string, settings: TranslationSettings) {
  return translateHtml(text, settings);
}

/**
 * Run a translation action with the stored preferences.
 * A missing token of the selected provider opens the configuration dialog
 * instead of running the action, no enabled provider opens the warning dialog,
 * and a failure is reported once instead of escaping to the caller.
 * @param failureMessage Console message used when the action fails.
 * @param action Work to run with the stored preferences.
 */
export async function runTranslation(
  failureMessage: string,
  action: (settings: TranslationSettings) => Promise<void>,
): Promise<void> {
  const settings = readTranslationSettings();
  const blocked = blockedReason(settings);
  if (blocked === "token") {
    showTokenMissingDialog();
    return;
  }
  if (blocked === "provider") {
    showNoProviderDialog();
    return;
  }
  resetExhaustedProviders();
  try {
    await action(settings);
  } catch (error) {
    logger.error(failureMessage, error);
    showErrorDialog(describeTranslationError(error));
  }
}
