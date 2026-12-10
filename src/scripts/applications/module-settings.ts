/**
 * Render the client diagnostics window.
 * @module
 */

import type { ApplicationRenderOptions } from "@client/applications/_types.mjs";
import { getModuleVersion, MODULE_ID, MODULE_PATH, MODULE_TITLE, translationKey } from "../constants.ts";
import {
  isProviderId,
  PROVIDER_IDS,
  providerLabelKey,
  providerRequiresToken,
  type ProviderId,
} from "../features/translation/providers/provider.ts";
import {
  readTranslationSettings,
  TRANSLATION_SETTING_KEYS,
  type TranslationSettings,
} from "../features/translation/settings.ts";
import { reportError } from "../logger.ts";
import { getDebugEnabled, getIssueTrackerUrl, setDebugEnabled } from "../settings.ts";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/**
 * Describe the configuration state of one provider.
 * @param provider Provider to describe.
 * @param settings Preferences of the current world.
 */
function providerStatus(provider: ProviderId, settings: TranslationSettings) {
  if (provider === "deepl") {
    const key = settings.deepLToken ? "Application.Providers.Ready" : "Application.Providers.TokenMissing";
    return game.i18n.localize(translationKey(key));
  }
  if (provider === "libretranslate") {
    return game.i18n.format(translationKey("Application.Providers.Endpoint"), {
      endpoint: settings.libreTranslateEndpoint,
    });
  }
  if (provider === "lingva") {
    return game.i18n.format(translationKey("Application.Providers.Instances"), {
      count: String(settings.lingvaInstances.length),
    });
  }
  return game.i18n.localize(translationKey("Application.Providers.NoKey"));
}

/** Render and update the per-client debug setting and the world provider. */
export class ModuleSettingsApplication extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-settings`,
    classes: [MODULE_ID],
    tag: "section",
    position: { width: 460, height: "auto" as const },
    window: { title: MODULE_TITLE, icon: "fa-solid fa-gears", resizable: false },
    actions: {
      /** Toggle the debug preference for this client. */
      toggleDebug: ModuleSettingsApplication.toggleDebug,
      /** Make the provider of the pressed button the active one. */
      selectProvider: ModuleSettingsApplication.selectProvider,
    },
  };

  static PARTS = {
    content: { template: `${MODULE_PATH}/templates/module-settings.hbs` },
  };

  /** Prepare the version, labels, provider list and debug state for the settings template. */
  async _prepareContext(options: ApplicationRenderOptions) {
    const context = await super._prepareContext(options);
    const enabled = getDebugEnabled();
    const settings = readTranslationSettings();
    return {
      ...context,
      moduleTitle: MODULE_TITLE,
      version: getModuleVersion(),
      icon: `${MODULE_PATH}/assets/module-icon.svg`,
      enabled,
      issueTrackerUrl: getIssueTrackerUrl(),
      canSelectProvider: Boolean(game.user?.isGM),
      provider: settings.provider,
      providers: PROVIDER_IDS.map((provider) => ({
        id: provider,
        label: game.i18n.localize(providerLabelKey(provider)),
        status: providerStatus(provider, settings),
        active: provider === settings.provider,
        requiresToken: providerRequiresToken(provider),
      })),
      labels: {
        title: translationKey("Application.Title"),
        description: translationKey("Application.Description"),
        setting: translationKey("Application.DebugLabel"),
        status: translationKey(enabled ? "Application.Enabled" : "Application.Disabled"),
        toggle: translationKey(enabled ? "Application.DisableDebug" : "Application.EnableDebug"),
        reportIssue: translationKey("Settings.ReportIssue"),
        note: translationKey("Application.Note"),
        providersTitle: translationKey("Application.Providers.Title"),
        providersHint: translationKey("Application.Providers.Hint"),
        active: translationKey("Application.Providers.Active"),
      },
    };
  }

  /** Store the provider selected in this window and refresh the list. */
  static async selectProvider(this: ModuleSettingsApplication, event: PointerEvent, target: HTMLElement) {
    event.preventDefault();
    const provider = target.dataset.provider;
    if (!provider) return;
    await this.selectProviderById(provider);
  }

  /** Write the provider setting and re-render the window. */
  async selectProviderById(value: string) {
    if (!game.user?.isGM || !isProviderId(value)) return;
    try {
      await game.settings.set(MODULE_ID, TRANSLATION_SETTING_KEYS.provider, value);
      await this.render({ force: false });
    } catch (error) {
      reportError("Updating the translation provider", error);
    }
  }

  /** Toggle debug logging and refresh the settings window. */
  static async toggleDebug(this: ModuleSettingsApplication, event: PointerEvent, target: HTMLElement) {
    event.preventDefault();
    const button = target as HTMLButtonElement;
    button.disabled = true;
    try {
      await setDebugEnabled(!getDebugEnabled());
      await this.render({ force: false });
    } catch (error) {
      reportError("Updating debug logging", error);
    } finally {
      button.disabled = false;
    }
  }
}
