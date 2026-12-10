/**
 * Build the translation engine selected in the settings.
 * @module
 */

import type { TranslationSettings } from "../settings.ts";
import { DeepLProvider } from "./deepl-provider.ts";
import { LibreTranslateProvider } from "./libretranslate-provider.ts";
import { LingvaProvider } from "./lingva-provider.ts";
import { MyMemoryProvider } from "./mymemory-provider.ts";
import type { TranslationProvider } from "./provider.ts";

/**
 * Create the engine selected in the settings.
 * @param settings Preferences of the current translation run.
 */
export function createProvider(settings: TranslationSettings): TranslationProvider {
  if (settings.provider === "libretranslate") {
    return new LibreTranslateProvider({
      endpoint: settings.libreTranslateEndpoint,
      token: settings.libreTranslateToken,
    });
  }
  if (settings.provider === "deepl") {
    return new DeepLProvider({
      token: settings.deepLToken,
      proxyUrl: settings.deepLProxyUrl,
      formality: settings.formality,
      glossaryId: settings.deepLGlossaryId,
    });
  }
  if (settings.provider === "lingva") return new LingvaProvider({ instances: settings.lingvaInstances });
  return new MyMemoryProvider({ email: settings.myMemoryEmail });
}
