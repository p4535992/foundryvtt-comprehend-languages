/**
 * Translation entry points of the module API, which work without a sheet.
 * @module
 */

import { ActorTranslator } from "./actor-translator.ts";
import {
  InvalidTokenError,
  NoProviderEnabledError,
  NotAuthorizedError,
  TranslationError,
  UnsupportedDocumentError,
} from "./errors.ts";
import { ItemTranslator } from "./item-translator.ts";
import { JournalEntryTranslator } from "./journal-translator.ts";
import { resetExhaustedProviders } from "./providers/chain-provider.ts";
import { readTranslationSettings, TARGET_LANGUAGE_CODES, type TranslationSettings } from "./settings.ts";
import { blockedReason, translateWithSettings } from "./translation-run.ts";

/** Documents the module API translates. */
export type TranslatableDocument = JournalEntry | Item | Actor;

/** Overrides a caller can pass to a translation requested through the API. */
export interface TranslationOptions {
  /** Translate the document in place instead of creating a copy. Defaults to the stored setting. */
  inPlace?: boolean;
  /** Target language code of the run, such as `DE`. Defaults to the stored setting. */
  targetLanguage?: string;
}

/** Outcome of a document translation requested through the API. */
export interface TranslationOutcome {
  /** UUID of the translated document: the copy, or the original when the run was in place. */
  uuid: string;
  /** Name of the translated document. */
  name: string;
  /** Type of the translated document. */
  type: "JournalEntry" | "Item" | "Actor";
  /** Whether the original document was translated in place. */
  inPlace: boolean;
}

/**
 * Resolve the document a UUID names, following a journal page to its entry.
 * @param uuid UUID of a journal entry, a journal page, an item, or an actor.
 * @returns The document to translate, or null when the UUID names something else.
 */
async function resolveTranslatableDocument(uuid: string): Promise<TranslatableDocument | null> {
  const resolved = await foundry.utils.fromUuid(uuid);
  if (resolved instanceof JournalEntryPage) return resolved.parent ?? null;
  if (resolved instanceof JournalEntry || resolved instanceof Item || resolved instanceof Actor) return resolved;
  return null;
}

/**
 * Read the stored preferences of a run and apply the overrides of the caller.
 * @param options Overrides of the caller.
 * @returns Preferences of the run.
 */
function resolveSettings(options: TranslationOptions): TranslationSettings {
  const settings = readTranslationSettings();
  const targetLanguage = options.targetLanguage ?? settings.targetLanguage;
  if (!TARGET_LANGUAGE_CODES.includes(targetLanguage)) {
    throw new TranslationError(`The target language "${targetLanguage}" is not supported by the module.`);
  }
  return { ...settings, targetLanguage, inPlace: options.inPlace ?? settings.inPlace };
}

/**
 * Report why a run cannot start, as a failure the caller can inspect.
 * @param settings Preferences of the run.
 */
function assertRunnable(settings: TranslationSettings) {
  const blocked = blockedReason(settings);
  if (blocked === "token") {
    throw new InvalidTokenError(
      `The ${settings.provider} provider needs an authentication key. Set it in the module settings.`,
    );
  }
  if (blocked === "provider") throw new NoProviderEnabledError();
}

/**
 * Type name of a translatable document.
 * @param documentToTranslate Document to inspect.
 */
function documentType(documentToTranslate: TranslatableDocument): TranslationOutcome["type"] {
  if (documentToTranslate instanceof JournalEntry) return "JournalEntry";
  if (documentToTranslate instanceof Item) return "Item";
  return "Actor";
}

/**
 * Translate one document with the given preferences.
 * @param documentToTranslate Document to translate.
 * @param settings Preferences of the run.
 * @returns The translated document, or null when there is nothing to translate.
 */
async function translateDocument(
  documentToTranslate: TranslatableDocument,
  settings: TranslationSettings,
): Promise<TranslatableDocument | null> {
  if (documentToTranslate instanceof JournalEntry) {
    return new JournalEntryTranslator().translate(documentToTranslate, settings);
  }
  if (documentToTranslate instanceof Item) return new ItemTranslator().translate(documentToTranslate, settings);
  return new ActorTranslator().translate(documentToTranslate, settings);
}

/**
 * Translate the document a UUID names, without opening its sheet.
 * A journal page UUID translates the entry that owns the page.
 * @param uuid UUID of a journal entry, a journal page, an item, or an actor.
 * @param options Overrides of the stored preferences.
 * @returns The outcome of the run, or null when the document has nothing to translate.
 */
export async function translateDocumentByUuid(
  uuid: string,
  options: TranslationOptions = {},
): Promise<TranslationOutcome | null> {
  if (!game.user?.isGM) throw new NotAuthorizedError();
  const documentToTranslate = await resolveTranslatableDocument(uuid);
  if (!documentToTranslate) throw new UnsupportedDocumentError(uuid);
  const settings = resolveSettings(options);
  assertRunnable(settings);
  resetExhaustedProviders();
  const translated = await translateDocument(documentToTranslate, settings);
  if (!translated) return null;
  return {
    uuid: translated.uuid ?? uuid,
    name: translated.name,
    type: documentType(translated),
    inPlace: settings.inPlace,
  };
}

/**
 * Translate a text or HTML fragment with the stored preferences.
 * @param text Text or HTML fragment to translate.
 * @param options Overrides of the stored preferences.
 * @returns The translated fragment, or the input when it has no text.
 */
export async function translateTextFragment(text: string, options: TranslationOptions = {}): Promise<string> {
  const settings = resolveSettings(options);
  assertRunnable(settings);
  resetExhaustedProviders();
  return translateWithSettings(text, settings);
}
