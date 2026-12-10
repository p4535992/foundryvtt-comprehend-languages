/**
 * Contract shared by the translation engines of the module.
 * @module
 */

import { translationKey } from "../../../constants.ts";

/** Translation engines supported by the module, in the order shown in the settings. */
export const PROVIDER_IDS = ["mymemory", "lingva", "libretranslate", "deepl"] as const;

/** Identifier of a translation engine. */
export type ProviderId = (typeof PROVIDER_IDS)[number];

/** Localization key suffix of each provider label. */
const PROVIDER_LABEL_KEYS: Record<ProviderId, string> = {
  mymemory: "MyMemory",
  lingva: "Lingva",
  libretranslate: "LibreTranslate",
  deepl: "DeepL",
};

/** One translation request sent to a provider. */
export interface TranslateRequest {
  /** Text or HTML fragment to translate. */
  text: string;
  /** Source language code, or `auto` when the provider detects the language. */
  sourceLang?: string;
  /** Target language code. */
  targetLang: string;
  /** Whether `text` is an HTML fragment instead of plain text. */
  isHtml?: boolean;
}

/** Translation engine used by the module. */
export interface TranslationProvider {
  /** Identifier stored in the provider setting. */
  readonly id: ProviderId;
  /** Whether the engine accepts an HTML fragment instead of plain text. */
  readonly supportsNativeHtml: boolean;
  /** Longest text sent in one request, in characters. */
  readonly maxChunkLength: number;
  /**
   * Translate one request.
   * @param request Text, languages, and format of the request.
   */
  translate(request: TranslateRequest): Promise<string>;
}

/**
 * Report whether a stored value is a known provider.
 * @param value Value read from the settings.
 */
export function isProviderId(value: unknown): value is ProviderId {
  return typeof value === "string" && (PROVIDER_IDS as readonly string[]).includes(value);
}

/**
 * Localization key of a provider label.
 * @param provider Provider whose label is resolved.
 */
export function providerLabelKey(provider: ProviderId) {
  return translationKey(`Translation.Providers.${PROVIDER_LABEL_KEYS[provider]}`);
}

/**
 * Report whether a provider needs an authentication key before it can run.
 * @param provider Provider to inspect.
 */
export function providerRequiresToken(provider: ProviderId) {
  return provider === "deepl";
}
