import { moduleApi } from "../api.ts";
import {
  registerTranslationHeaderControls,
  registerTranslationKeybinding,
} from "../features/translation/header-controls.ts";
import { registerLinkRedirect } from "../features/translation/link-redirect.ts";
import { registerTranslationSettings } from "../features/translation/settings.ts";
import { registerTranslationMapSetting } from "../features/translation/translation-map.ts";
import { HandlebarsHelpers } from "../handlebars-helpers.ts";
import { registerModuleApi } from "../module-registry.ts";
import { registerSettings } from "../settings.ts";
import { registerSocketHandlers } from "../socket/handlers.ts";

/** Register the module API, translation controls, settings, hooks and socket handlers at startup. */
export function onInit() {
  registerModuleApi(moduleApi);
  registerSettings();
  registerTranslationSettings();
  registerTranslationMapSetting();
  registerTranslationKeybinding();
  registerTranslationHeaderControls();
  registerLinkRedirect();
  HandlebarsHelpers.register();
  registerSocketHandlers();
}
