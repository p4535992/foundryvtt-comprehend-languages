/**
 * Register and read the translation preferences of every provider.
 * @module
 */

import { MODULE_ID, translationKey } from "../../constants.ts";
import { LIBRETRANSLATE_DEFAULT_ENDPOINT } from "./providers/libretranslate-provider.ts";
import { LINGVA_DEFAULT_INSTANCES } from "./providers/lingva-provider.ts";
import { isProviderId, PROVIDER_IDS, providerLabelKey, type ProviderId } from "./providers/provider.ts";

/**
 * Stored setting keys. Each provider keeps its own prefix, and the keys of the
 * previous releases are unchanged, so an existing world keeps its token and
 * preferences after the upgrade.
 */
export const TRANSLATION_SETTING_KEYS = Object.freeze({
  provider: "provider",
  sourceLanguage: "source-language",
  targetLanguage: "target-language",
  preserveHtml: "preserve-html",
  formality: "formality",
  inPlace: "in-place",
  separateFolder: "separate-folder",
  translateFolderName: "translate-folder-name",
  translateDocumentNames: "translate-journal-name",
  linkRedirect: "link-redirect",
  myMemoryEmail: "mymemory-email",
  lingvaInstances: "lingva-instances",
  libreTranslateEndpoint: "libretranslate-endpoint",
  libreTranslateToken: "libretranslate-token",
  deepLToken: "deepl-token",
  deepLProxyUrl: "deepl-proxy-url",
  deepLGlossaryId: "deepl-glossary-id",
  microsoftToken: "microsoft-token",
  microsoftRegion: "microsoft-region",
  microsoftProxyUrl: "microsoft-proxy-url",
  providerChain: "provider-chain",
});

/** Preference of one provider stored in its own setting. */
export type ProviderPreferenceName = "enabled" | "priority";

/**
 * Stored key of a preference of one provider, such as `deepl-priority`.
 * @param provider Provider that owns the preference.
 * @param preference Preference stored in the key.
 */
export function providerSettingKey(provider: ProviderId, preference: ProviderPreferenceName) {
  return `${provider}-${preference}`;
}

/** Priorities a provider can have in the chain, from the first to the last. */
export const PROVIDER_PRIORITIES = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

/** Whether a provider takes part in the translation, and its place in the chain. */
export interface ProviderPreference {
  enabled: boolean;
  priority: number;
}

/** Provider used when the setting has no stored value. */
export const DEFAULT_PROVIDER: ProviderId = "mymemory";
/** Source language used when the setting has no stored value. */
export const DEFAULT_SOURCE_LANGUAGE = "en";
/**
 * Target language used when the setting has no stored value. It stays `DE`, the
 * default of the previous releases, so an existing world is not translated into
 * another language after the upgrade.
 */
export const DEFAULT_TARGET_LANGUAGE = "DE";
/** DeepL formality used when the setting has no stored value. */
export const DEFAULT_FORMALITY = "prefer_more";
/** Lingva instances used when the setting has no stored value. */
export const DEFAULT_LINGVA_INSTANCES = LINGVA_DEFAULT_INSTANCES.join(",");
/** LibreTranslate endpoint used when the setting has no stored value. */
export const DEFAULT_LIBRETRANSLATE_ENDPOINT = LIBRETRANSLATE_DEFAULT_ENDPOINT;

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

/** Translation preferences read from the current client. */
export interface TranslationSettings {
  provider: ProviderId;
  sourceLanguage: string;
  targetLanguage: string;
  preserveHtml: boolean;
  formality: Formality;
  inPlace: boolean;
  separateFolder: boolean;
  translateFolderName: boolean;
  translateDocumentNames: boolean;
  linkRedirect: boolean;
  myMemoryEmail: string;
  lingvaInstances: string[];
  libreTranslateEndpoint: string;
  libreTranslateToken: string;
  deepLToken: string;
  deepLProxyUrl: string;
  deepLGlossaryId: string;
  microsoftToken: string;
  microsoftRegion: string;
  microsoftProxyUrl: string;
  providerChain: boolean;
  providers: Record<ProviderId, ProviderPreference>;
}

function languageChoices() {
  return Object.fromEntries(
    TARGET_LANGUAGE_CODES.map((code) => [code, translationKey(`Translation.Languages.${code}`)]),
  );
}

function sourceLanguageChoices() {
  const choices: Record<string, string> = { auto: translationKey("Translation.Languages.Auto") };
  for (const code of TARGET_LANGUAGE_CODES) {
    choices[code.toLowerCase()] = translationKey(`Translation.Languages.${code}`);
  }
  return choices;
}

function providerChoices() {
  return Object.fromEntries(PROVIDER_IDS.map((provider) => [provider, providerLabelKey(provider)]));
}

function registerString(key: string, name: string, value: string, choices?: Record<string, string>, config = true) {
  game.settings.register(MODULE_ID, key, {
    name: translationKey(`Translation.Settings.${name}.Name`),
    hint: translationKey(`Translation.Settings.${name}.Hint`),
    scope: "world",
    config,
    type: String,
    default: value,
    ...(choices ? { choices } : {}),
  });
}

function registerBoolean(key: string, name: string, value: boolean, config = true) {
  game.settings.register(MODULE_ID, key, {
    name: translationKey(`Translation.Settings.${name}.Name`),
    hint: translationKey(`Translation.Settings.${name}.Hint`),
    scope: "world",
    config,
    type: Boolean,
    default: value,
  });
}

function registerNumber(key: string, name: string, value: number, config = true) {
  game.settings.register(MODULE_ID, key, {
    name: translationKey(`Translation.Settings.${name}.Name`),
    hint: translationKey(`Translation.Settings.${name}.Hint`),
    scope: "world",
    config,
    type: Number,
    default: value,
  });
}

/** Register the translation settings during Foundry's init hook. */
export function registerTranslationSettings() {
  registerString(TRANSLATION_SETTING_KEYS.provider, "Provider", DEFAULT_PROVIDER, providerChoices());
  registerString(
    TRANSLATION_SETTING_KEYS.sourceLanguage,
    "SourceLanguage",
    DEFAULT_SOURCE_LANGUAGE,
    sourceLanguageChoices(),
  );
  registerString(TRANSLATION_SETTING_KEYS.targetLanguage, "TargetLanguage", DEFAULT_TARGET_LANGUAGE, languageChoices());
  registerBoolean(TRANSLATION_SETTING_KEYS.preserveHtml, "PreserveHtml", true);
  registerString(TRANSLATION_SETTING_KEYS.formality, "Formality", DEFAULT_FORMALITY, {
    prefer_more: translationKey("Translation.Settings.Formality.More"),
    prefer_less: translationKey("Translation.Settings.Formality.Less"),
  });
  registerBoolean(TRANSLATION_SETTING_KEYS.inPlace, "InPlace", false);
  registerBoolean(TRANSLATION_SETTING_KEYS.separateFolder, "SeparateFolder", false);
  registerBoolean(TRANSLATION_SETTING_KEYS.translateFolderName, "TranslateFolderName", false);
  registerBoolean(TRANSLATION_SETTING_KEYS.translateDocumentNames, "TranslateDocumentNames", false);
  registerBoolean(TRANSLATION_SETTING_KEYS.linkRedirect, "LinkRedirect", true);
  registerString(TRANSLATION_SETTING_KEYS.myMemoryEmail, "MyMemoryEmail", "");
  registerString(TRANSLATION_SETTING_KEYS.lingvaInstances, "LingvaInstances", DEFAULT_LINGVA_INSTANCES);
  registerString(
    TRANSLATION_SETTING_KEYS.libreTranslateEndpoint,
    "LibreTranslateEndpoint",
    DEFAULT_LIBRETRANSLATE_ENDPOINT,
  );
  registerString(TRANSLATION_SETTING_KEYS.libreTranslateToken, "LibreTranslateToken", "");
  registerString(TRANSLATION_SETTING_KEYS.deepLToken, "DeepLToken", "");
  registerString(TRANSLATION_SETTING_KEYS.deepLProxyUrl, "DeepLProxyUrl", "");
  registerString(TRANSLATION_SETTING_KEYS.deepLGlossaryId, "DeepLGlossaryId", "");
  registerString(TRANSLATION_SETTING_KEYS.microsoftToken, "MicrosoftToken", "");
  registerString(TRANSLATION_SETTING_KEYS.microsoftRegion, "MicrosoftRegion", "");
  registerString(TRANSLATION_SETTING_KEYS.microsoftProxyUrl, "MicrosoftProxyUrl", "");
  registerBoolean(TRANSLATION_SETTING_KEYS.providerChain, "ProviderChain", false);
  for (const [index, provider] of PROVIDER_IDS.entries()) {
    registerBoolean(providerSettingKey(provider, "enabled"), "ProviderEnabled", true, false);
    registerNumber(providerSettingKey(provider, "priority"), "ProviderPriority", index + 1, false);
  }
}

function readSetting<T>(key: string, fallback: T): T {
  const value = game.settings.get(MODULE_ID, key);
  return (value ?? fallback) as T;
}

/** Read the provider selected in the world, falling back to the default one. */
export function readProviderId(): ProviderId {
  const value = readSetting<string>(TRANSLATION_SETTING_KEYS.provider, DEFAULT_PROVIDER);
  return isProviderId(value) ? value : DEFAULT_PROVIDER;
}

/** Split the comma-separated list of Lingva instances. */
function readInstances(value: string) {
  return value
    .split(",")
    .map((instance) => instance.trim())
    .filter((instance) => instance.length > 0);
}

/** Read the enabled state and the chain priority of every provider. */
function readProviderPreferences() {
  const preferences = {} as Record<ProviderId, ProviderPreference>;
  for (const [index, provider] of PROVIDER_IDS.entries()) {
    preferences[provider] = {
      enabled: Boolean(readSetting(providerSettingKey(provider, "enabled"), true)),
      priority: Number(readSetting(providerSettingKey(provider, "priority"), index + 1)),
    };
  }
  return preferences;
}

/** Read the stored translation preferences once for a translation run. */
export function readTranslationSettings(): TranslationSettings {
  return {
    provider: readProviderId(),
    sourceLanguage: readSetting(TRANSLATION_SETTING_KEYS.sourceLanguage, DEFAULT_SOURCE_LANGUAGE).toLowerCase(),
    targetLanguage: readSetting(TRANSLATION_SETTING_KEYS.targetLanguage, DEFAULT_TARGET_LANGUAGE),
    preserveHtml: readSetting(TRANSLATION_SETTING_KEYS.preserveHtml, true),
    formality: readSetting<Formality>(TRANSLATION_SETTING_KEYS.formality, DEFAULT_FORMALITY),
    inPlace: readSetting(TRANSLATION_SETTING_KEYS.inPlace, false),
    separateFolder: readSetting(TRANSLATION_SETTING_KEYS.separateFolder, false),
    translateFolderName: readSetting(TRANSLATION_SETTING_KEYS.translateFolderName, false),
    translateDocumentNames: readSetting(TRANSLATION_SETTING_KEYS.translateDocumentNames, false),
    linkRedirect: readSetting(TRANSLATION_SETTING_KEYS.linkRedirect, true),
    myMemoryEmail: readSetting(TRANSLATION_SETTING_KEYS.myMemoryEmail, ""),
    lingvaInstances: readInstances(readSetting(TRANSLATION_SETTING_KEYS.lingvaInstances, DEFAULT_LINGVA_INSTANCES)),
    libreTranslateEndpoint: readSetting(
      TRANSLATION_SETTING_KEYS.libreTranslateEndpoint,
      DEFAULT_LIBRETRANSLATE_ENDPOINT,
    ),
    libreTranslateToken: readSetting(TRANSLATION_SETTING_KEYS.libreTranslateToken, ""),
    deepLToken: readSetting(TRANSLATION_SETTING_KEYS.deepLToken, ""),
    deepLProxyUrl: readSetting(TRANSLATION_SETTING_KEYS.deepLProxyUrl, ""),
    deepLGlossaryId: readSetting(TRANSLATION_SETTING_KEYS.deepLGlossaryId, ""),
    microsoftToken: readSetting(TRANSLATION_SETTING_KEYS.microsoftToken, ""),
    microsoftRegion: readSetting(TRANSLATION_SETTING_KEYS.microsoftRegion, ""),
    microsoftProxyUrl: readSetting(TRANSLATION_SETTING_KEYS.microsoftProxyUrl, ""),
    providerChain: Boolean(readSetting(TRANSLATION_SETTING_KEYS.providerChain, false)),
    providers: readProviderPreferences(),
  };
}
