/**
 * Remember which document is the translated copy of which original, so a link
 * to the original can open the copy of the target language.
 * @module
 */

import { MODULE_ID, translationKey } from "../../constants.ts";

/**
 * Stored key of the map. It stays out of the settings page, because it is not a
 * preference of the operator but the record of the translations of the world.
 */
export const TRANSLATION_MAP_KEY = "translation-map";

/** Document types the module translates and can point a link to. */
export const LINKED_DOCUMENT_TYPES = Object.freeze(["JournalEntry", "Item", "Actor"]);

/** Translated copy of one document. */
export interface TranslatedDocument {
  /** UUID of the translated document. */
  uuid: string;
  /** Original page id to translated page id, for the pages of a journal entry. */
  pages?: Record<string, string>;
}

/** Original document UUID to target language to its translated copy. */
export type TranslationMap = Record<string, Record<string, TranslatedDocument>>;

/**
 * Key of the map that owns a document, or one of its pages.
 * @param uuid UUID of a document or of a journal page.
 * @returns The `<type>.<id>` key, or null for a document the module does not translate.
 */
export function documentKey(uuid: string) {
  const parts = uuid.split(".");
  if (parts.length < 2 || !LINKED_DOCUMENT_TYPES.includes(parts[0])) return null;
  return `${parts[0]}.${parts[1]}`;
}

/**
 * Page id of a journal page UUID.
 * @param uuid UUID of a document or of a journal page.
 * @returns The page id, or null when the UUID names a document.
 */
export function pageIdOf(uuid: string) {
  const parts = uuid.split(".");
  return parts.length === 4 && parts[2] === "JournalEntryPage" ? parts[3] : null;
}

/**
 * UUID of the translation of a link target.
 * @param map Translations of the world.
 * @param uuid UUID the link points to.
 * @param language Target language of the translation.
 * @returns The UUID of the translated document or page, or null when the link stays on the original.
 */
export function resolveTranslation(map: TranslationMap, uuid: string, language: string) {
  const key = documentKey(uuid);
  if (!key) return null;
  const translation = map[key]?.[language];
  if (!translation?.uuid) return null;
  const pageId = pageIdOf(uuid);
  if (!pageId) return translation.uuid;
  const translatedPageId = translation.pages?.[pageId];
  return translatedPageId ? `${translation.uuid}.JournalEntryPage.${translatedPageId}` : translation.uuid;
}

/**
 * Language of the copy that a document is, when the map records it as a translation.
 * @param map Translations of the world.
 * @param uuid UUID of a document or of a journal page.
 * @returns The language the document translates, or null when it is not a recorded copy.
 */
export function translationLanguageOf(map: TranslationMap, uuid: string) {
  const key = documentKey(uuid);
  if (!key) return null;
  for (const languages of Object.values(map)) {
    for (const [language, translation] of Object.entries(languages)) {
      if (translation.uuid === key) return language;
    }
  }
  return null;
}

/**
 * Add or replace the translation of one document.
 * @param map Translations of the world.
 * @param originalUuid UUID of the translated document.
 * @param language Target language of the translation.
 * @param translation Translated copy.
 * @returns The updated map, or the same map when the document cannot be recorded.
 */
export function recordTranslation(
  map: TranslationMap,
  originalUuid: string,
  language: string,
  translation: TranslatedDocument,
) {
  const key = documentKey(originalUuid);
  if (!key || !translation.uuid) return map;
  return { ...map, [key]: { ...map[key], [language]: { ...translation } } };
}

/**
 * Remove a document from the map, as an original and as a translation.
 * @param map Translations of the world.
 * @param uuid UUID of the deleted document.
 * @returns The updated map, or the same map when the document was not recorded.
 */
export function pruneTranslationMap(map: TranslationMap, uuid: string) {
  const key = documentKey(uuid);
  if (!key) return map;
  const pageId = pageIdOf(uuid);
  const pruned: TranslationMap = {};
  let changed = false;
  for (const [original, languages] of Object.entries(map)) {
    if (original === key) {
      changed = true;
      continue;
    }
    const kept: Record<string, TranslatedDocument> = {};
    for (const [language, translation] of Object.entries(languages)) {
      if (!pageId && translation.uuid === key) {
        changed = true;
        continue;
      }
      const originalPageId = pageId
        ? Object.keys(translation.pages ?? {}).find((id) => translation.pages?.[id] === pageId)
        : undefined;
      if (originalPageId) {
        const pages = { ...translation.pages };
        delete pages[originalPageId];
        kept[language] = { ...translation, pages };
        changed = true;
        continue;
      }
      kept[language] = translation;
    }
    if (Object.keys(kept).length > 0) pruned[original] = kept;
  }
  return changed ? pruned : map;
}

/**
 * Read the stored map, ignoring a value that does not have the expected shape.
 * @returns Translations of the world, empty when nothing was recorded yet.
 */
export function readTranslationMap(): TranslationMap {
  const stored: unknown = game.settings.get(MODULE_ID, TRANSLATION_MAP_KEY);
  return stored && typeof stored === "object" && !Array.isArray(stored) ? (stored as TranslationMap) : {};
}

/**
 * Store the map of the world. Only a Gamemaster can write a world setting.
 * @param map Translations of the world.
 */
async function writeTranslationMap(map: TranslationMap) {
  if (!game.user?.isGM) return;
  await game.settings.set(MODULE_ID, TRANSLATION_MAP_KEY, map);
}

/**
 * Remember that a document is the translated copy of another one.
 * @param original Document that was translated.
 * @param translated Document created by the translation.
 * @param language Target language of the translation.
 * @param pages Original page id to translated page id, for a journal entry.
 */
export async function rememberTranslation(
  original: { uuid: string | null },
  translated: { uuid: string | null },
  language: string,
  pages?: Record<string, string>,
) {
  if (!original.uuid || !translated.uuid) return;
  const map = readTranslationMap();
  const translation: TranslatedDocument = { uuid: translated.uuid };
  if (pages && Object.keys(pages).length > 0) translation.pages = pages;
  const recorded = recordTranslation(map, original.uuid, language, translation);
  if (recorded === map) return;
  await writeTranslationMap(recorded);
}

/**
 * Forget a document that no longer exists, both as an original and as a translation.
 * @param uuid UUID of the deleted document.
 */
export async function forgetTranslation(uuid: string) {
  const map = readTranslationMap();
  const pruned = pruneTranslationMap(map, uuid);
  if (pruned === map) return;
  await writeTranslationMap(pruned);
}

/** Register the map during Foundry's init hook. It has no field in the settings page. */
export function registerTranslationMapSetting() {
  game.settings.register(MODULE_ID, TRANSLATION_MAP_KEY, {
    name: translationKey("Translation.Settings.LinkRedirect.Name"),
    hint: translationKey("Translation.Settings.LinkRedirect.Hint"),
    scope: "world",
    config: false,
    type: Object,
    default: {},
  });
}
