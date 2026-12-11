/**
 * Contract shared by the translation engines of the module.
 * @module
 */

import { translationKey } from "../../../constants.ts";
import type { TranslationSettings } from "../settings.ts";
import {
  DailyLimitError,
  InvalidTokenError,
  ProviderUnavailableError,
  QuotaExceededError,
  TooManyRequestsError,
} from "../errors.ts";

/** Translation engines supported by the module, in the order shown in the settings. */
export const PROVIDER_IDS = ["mymemory", "lingva", "libretranslate", "deepl", "microsoft"] as const;

/** Identifier of a translation engine. */
export type ProviderId = (typeof PROVIDER_IDS)[number];

/** Localization key suffix of each provider label. */
const PROVIDER_LABEL_KEYS: Record<ProviderId, string> = {
  mymemory: "MyMemory",
  lingva: "Lingva",
  libretranslate: "LibreTranslate",
  deepl: "DeepL",
  microsoft: "Microsoft",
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
  /** Whether the engine is configured enough to receive a request. */
  isReady(): boolean;
  /**
   * Report whether a failure of this engine hands the request to the next one.
   * @param error Failure raised by {@link translate}.
   */
  shouldFallback(error: unknown): boolean;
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
  return provider === "deepl" || provider === "microsoft";
}

/**
 * Authentication key stored for a provider.
 * @param provider Provider whose key is read.
 * @param settings Preferences of the current translation run.
 * @returns The stored key, or an empty string for a provider that needs none.
 */
export function providerToken(provider: ProviderId, settings: TranslationSettings) {
  if (provider === "deepl") return settings.deepLToken;
  if (provider === "microsoft") return settings.microsoftToken;
  return "";
}

/**
 * Report whether a failure justifies trying the next provider of the chain.
 * A quota, a daily limit, a rate limit, a rejected key, and an unreachable
 * service are failures of that engine, not of the translation itself.
 * @param error Failure raised by a provider.
 */
export function isFallbackError(error: unknown) {
  return (
    error instanceof QuotaExceededError ||
    error instanceof DailyLimitError ||
    error instanceof TooManyRequestsError ||
    error instanceof InvalidTokenError ||
    error instanceof ProviderUnavailableError
  );
}

/**
 * Report whether a failure leaves the provider unusable for the rest of the run.
 * A quota, a daily limit, and a rejected key need operator action, so the chain
 * stops asking that engine until the next run.
 * @param error Failure raised by a provider.
 */
export function isExhaustedError(error: unknown) {
  return error instanceof QuotaExceededError || error instanceof DailyLimitError || error instanceof InvalidTokenError;
}
