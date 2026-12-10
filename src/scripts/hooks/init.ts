import { moduleApi } from "../api.ts";
import {
  registerTranslationHeaderControls,
  registerTranslationKeybinding,
} from "../features/translation/header-controls.ts";
import { registerTranslationSettings } from "../features/translation/settings.ts";
import { HandlebarsHelpers } from "../handlebars-helpers.ts";
import { registerModuleApi } from "../module-registry.ts";
import { registerSettings } from "../settings.ts";
import { registerSocketHandlers } from "../socket/handlers.ts";

export function onInit() {
  registerModuleApi(moduleApi);
  registerSettings();
  registerTranslationSettings();
  registerTranslationKeybinding();
  registerTranslationHeaderControls();
  HandlebarsHelpers.register();
  registerSocketHandlers();
}
