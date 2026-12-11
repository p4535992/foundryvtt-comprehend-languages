/**
 * Build the translation engine selected in the settings, or the chain of the
 * enabled ones.
 * @module
 */

import type { TranslationSettings } from "../settings.ts";
import { ChainProvider } from "./chain-provider.ts";
import { DeepLProvider } from "./deepl-provider.ts";
import { LibreTranslateProvider } from "./libretranslate-provider.ts";
import { LingvaProvider } from "./lingva-provider.ts";
import { MicrosoftProvider } from "./microsoft-provider.ts";
import { MyMemoryProvider } from "./mymemory-provider.ts";
import { PROVIDER_IDS, type ProviderId, type TranslationProvider } from "./provider.ts";

/**
 * Create the engine of one provider.
 * @param provider Provider to build.
 * @param settings Preferences of the current translation run.
 */
export function createProviderInstance(provider: ProviderId, settings: TranslationSettings): TranslationProvider {
  if (provider === "libretranslate") {
    return new LibreTranslateProvider({
      endpoint: settings.libreTranslateEndpoint,
      token: settings.libreTranslateToken,
    });
  }
  if (provider === "deepl") {
    return new DeepLProvider({
      token: settings.deepLToken,
      proxyUrl: settings.deepLProxyUrl,
      formality: settings.formality,
      glossaryId: settings.deepLGlossaryId,
    });
  }
  if (provider === "microsoft") {
    return new MicrosoftProvider({
      token: settings.microsoftToken,
      region: settings.microsoftRegion,
      proxyUrl: settings.microsoftProxyUrl,
    });
  }
  if (provider === "lingva") return new LingvaProvider({ instances: settings.lingvaInstances });
  return new MyMemoryProvider({ email: settings.myMemoryEmail });
}

/**
 * List the providers the operator enabled, in the order of the chain.
 * Providers with the same priority keep the order of the provider list.
 * @param settings Preferences of the current translation run.
 */
export function enabledProviders(settings: TranslationSettings) {
  return PROVIDER_IDS.filter((provider) => settings.providers[provider].enabled).sort(
    (left, right) => settings.providers[left].priority - settings.providers[right].priority,
  );
}

/**
 * Report whether at least one provider can receive a request.
 * With the chain off, only the selected provider counts.
 * @param settings Preferences of the current translation run.
 */
export function hasUsableProvider(settings: TranslationSettings) {
  const providers = settings.providerChain ? enabledProviders(settings) : [settings.provider];
  return providers.some(
    (provider) => settings.providers[provider].enabled && createProviderInstance(provider, settings).isReady(),
  );
}

/**
 * Create the engine selected in the settings, or the chain of the enabled ones.
 * @param settings Preferences of the current translation run.
 */
export function createProvider(settings: TranslationSettings): TranslationProvider {
  if (!settings.providerChain) return createProviderInstance(settings.provider, settings);
  const providers = enabledProviders(settings)
    .map((provider) => createProviderInstance(provider, settings))
    .filter((provider) => provider.isReady());
  return new ChainProvider(providers);
}
