/**
 * Register and read the DeepL translation preferences.
 * @module
 */

import { MODULE_ID, translationKey } from "../../constants.ts";

/**
 * Stored setting keys. They keep the identifiers of the previous releases so an
 * existing world keeps its DeepL token and preferences after the upgrade.
 */
export const TRANSLATION_SETTING_KEYS = Object.freeze({
  deepLToken: "deepl-token",
  targetLanguage: "target-language",
  formality: "formality",
  inPlace: "in-place",
  separateFolder: "separate-folder",
  translateFolderName: "translate-folder-name",
  translateDocumentNames: "translate-journal-name",
});

/** DeepL target language used when the setting has no stored value. */
export const DEFAULT_TARGET_LANGUAGE = "DE";
/** DeepL formality used when the setting has no stored value. */
export const DEFAULT_FORMALITY = "prefer_more";
/** DeepL target languages supported by the module. */
export const TARGET_LANGUAGE_CODES = Object.freeze([
  "BG",
  "CS",
  "DA",
  "DE",
  "EL",
  "EN",
  "ES",
  "ET",
  "FI",
  "FR",
  "HU",
  "IT",
  "JA",
  "LT",
  "LV",
  "NL",
  "PL",
  "PT",
  "RO",
  "RU",
  "SK",
  "SL",
  "SV",
  "ZH",
]);

/** Formality values accepted by the DeepL API. */
export type Formality = typeof DEFAULT_FORMALITY | "prefer_less";

/** DeepL translation preferences read from the current client. */
export interface TranslationSettings {
  token: string;
  targetLanguage: string;
  formality: Formality;
  inPlace: boolean;
  separateFolder: boolean;
  translateFolderName: boolean;
  translateDocumentNames: boolean;
}

function languageChoices() {
  return Object.fromEntries(
    TARGET_LANGUAGE_CODES.map((code) => [code, translationKey(`Translation.Languages.${code}`)]),
  );
}

/** Register the translation settings during Foundry's init hook. */
export function registerTranslationSettings() {
  game.settings.register(MODULE_ID, TRANSLATION_SETTING_KEYS.deepLToken, {
    name: translationKey("Translation.Settings.DeepLToken.Name"),
    hint: translationKey("Translation.Settings.DeepLToken.Hint"),
    scope: "world",
    config: true,
    type: String,
    default: "",
  });

  game.settings.register(MODULE_ID, TRANSLATION_SETTING_KEYS.targetLanguage, {
    name: translationKey("Translation.Settings.TargetLanguage.Name"),
    hint: translationKey("Translation.Settings.TargetLanguage.Hint"),
    scope: "world",
    config: true,
    type: String,
    default: DEFAULT_TARGET_LANGUAGE,
    choices: languageChoices(),
  });

  game.settings.register(MODULE_ID, TRANSLATION_SETTING_KEYS.formality, {
    name: translationKey("Translation.Settings.Formality.Name"),
    hint: translationKey("Translation.Settings.Formality.Hint"),
    scope: "world",
    config: true,
    type: String,
    default: DEFAULT_FORMALITY,
    choices: {
      prefer_more: translationKey("Translation.Settings.Formality.More"),
      prefer_less: translationKey("Translation.Settings.Formality.Less"),
    },
  });

  game.settings.register(MODULE_ID, TRANSLATION_SETTING_KEYS.inPlace, {
    name: translationKey("Translation.Settings.InPlace.Name"),
    hint: translationKey("Translation.Settings.InPlace.Hint"),
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
  });

  game.settings.register(MODULE_ID, TRANSLATION_SETTING_KEYS.separateFolder, {
    name: translationKey("Translation.Settings.SeparateFolder.Name"),
    hint: translationKey("Translation.Settings.SeparateFolder.Hint"),
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
  });

  game.settings.register(MODULE_ID, TRANSLATION_SETTING_KEYS.translateFolderName, {
    name: translationKey("Translation.Settings.TranslateFolderName.Name"),
    hint: translationKey("Translation.Settings.TranslateFolderName.Hint"),
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
  });

  game.settings.register(MODULE_ID, TRANSLATION_SETTING_KEYS.translateDocumentNames, {
    name: translationKey("Translation.Settings.TranslateDocumentNames.Name"),
    hint: translationKey("Translation.Settings.TranslateDocumentNames.Hint"),
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
  });
}

function readSetting<T>(key: string, fallback: T): T {
  const value = game.settings.get(MODULE_ID, key);
  return (value ?? fallback) as T;
}

/** Read the stored translation preferences once for a translation run. */
export function readTranslationSettings(): TranslationSettings {
  return {
    token: readSetting(TRANSLATION_SETTING_KEYS.deepLToken, ""),
    targetLanguage: readSetting(TRANSLATION_SETTING_KEYS.targetLanguage, DEFAULT_TARGET_LANGUAGE),
    formality: readSetting<Formality>(TRANSLATION_SETTING_KEYS.formality, DEFAULT_FORMALITY),
    inPlace: readSetting(TRANSLATION_SETTING_KEYS.inPlace, false),
    separateFolder: readSetting(TRANSLATION_SETTING_KEYS.separateFolder, false),
    translateFolderName: readSetting(TRANSLATION_SETTING_KEYS.translateFolderName, false),
    translateDocumentNames: readSetting(TRANSLATION_SETTING_KEYS.translateDocumentNames, false),
  };
}
