/**
 * Render the client diagnostics window.
 * @module
 */

import type { ApplicationRenderOptions } from "@client/applications/_types.mjs";
import { getModuleVersion, MODULE_ID, MODULE_PATH, MODULE_TITLE, translationKey } from "../constants.ts";
import { enabledProviders } from "../features/translation/providers/provider-factory.ts";
import {
  isProviderId,
  PROVIDER_IDS,
  providerLabelKey,
  providerRequiresToken,
  type ProviderId,
} from "../features/translation/providers/provider.ts";
import {
  PROVIDER_PRIORITIES,
  providerSettingKey,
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
  if (!settings.providers[provider].enabled) {
    return game.i18n.localize(translationKey("Application.Providers.Disabled"));
  }
  if (provider === "deepl" || provider === "microsoft") {
    const token = provider === "deepl" ? settings.deepLToken : settings.microsoftToken;
    const key = token ? "Application.Providers.Ready" : "Application.Providers.TokenMissing";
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

/** Input rendered for one provider setting. */
interface ProviderFieldDefinition {
  /** Stored setting key. */
  key: string;
  /** Segment of the `Translation.Settings` label group. */
  name: string;
  /**
   * Input rendered for the setting: a text or password box, a button group of
   * choices, a checkbox, or the priority dropdown of the chain.
   */
  type: "text" | "password" | "select" | "checkbox" | "priority";
  /** Choices of a `select` field, as value to label key. */
  choices?: Record<string, string>;
}

/** Type of the value an input of the window writes. */
export type SettingKind = "string" | "number" | "boolean";

/**
 * Convert the value of an input to the type of its setting.
 * @param value Value read from the input.
 * @param kind Type of the stored setting.
 */
function coerceValue(value: string | boolean, kind: SettingKind) {
  if (kind === "boolean") return Boolean(value);
  if (kind === "number") return Number(value);
  return String(value);
}

/**
 * Fields shared by every provider: whether it takes part in the translation and
 * its place in the chain.
 * @param provider Provider that owns the preferences.
 */
function providerPreferenceFields(provider: ProviderId): ProviderFieldDefinition[] {
  return [
    { key: providerSettingKey(provider, "enabled"), name: "ProviderEnabled", type: "checkbox" },
    { key: providerSettingKey(provider, "priority"), name: "ProviderPriority", type: "priority" },
  ];
}

/**
 * Settings that configure each provider. The language and output options stay in
 * Foundry's settings page, so the window shows one provider at a time with only
 * the fields that belong to it.
 */
const PROVIDER_FIELDS: Record<ProviderId, readonly ProviderFieldDefinition[]> = {
  mymemory: [
    ...providerPreferenceFields("mymemory"),
    { key: TRANSLATION_SETTING_KEYS.myMemoryEmail, name: "MyMemoryEmail", type: "text" },
  ],
  lingva: [
    ...providerPreferenceFields("lingva"),
    { key: TRANSLATION_SETTING_KEYS.lingvaInstances, name: "LingvaInstances", type: "text" },
  ],
  libretranslate: [
    ...providerPreferenceFields("libretranslate"),
    { key: TRANSLATION_SETTING_KEYS.libreTranslateEndpoint, name: "LibreTranslateEndpoint", type: "text" },
    { key: TRANSLATION_SETTING_KEYS.libreTranslateToken, name: "LibreTranslateToken", type: "password" },
  ],
  deepl: [
    ...providerPreferenceFields("deepl"),
    { key: TRANSLATION_SETTING_KEYS.deepLToken, name: "DeepLToken", type: "password" },
    { key: TRANSLATION_SETTING_KEYS.deepLProxyUrl, name: "DeepLProxyUrl", type: "text" },
    {
      key: TRANSLATION_SETTING_KEYS.formality,
      name: "Formality",
      type: "select",
      choices: {
        prefer_more: translationKey("Translation.Settings.Formality.More"),
        prefer_less: translationKey("Translation.Settings.Formality.Less"),
      },
    },
    { key: TRANSLATION_SETTING_KEYS.deepLGlossaryId, name: "DeepLGlossaryId", type: "text" },
  ],
  microsoft: [
    ...providerPreferenceFields("microsoft"),
    { key: TRANSLATION_SETTING_KEYS.microsoftToken, name: "MicrosoftToken", type: "password" },
    { key: TRANSLATION_SETTING_KEYS.microsoftRegion, name: "MicrosoftRegion", type: "text" },
    { key: TRANSLATION_SETTING_KEYS.microsoftProxyUrl, name: "MicrosoftProxyUrl", type: "text" },
  ],
};

/**
 * Official documentation of each provider. The panel links to the page that
 * explains the settings of the selected engine, so the operator does not have
 * to search for it.
 */
const PROVIDER_DOCS: Record<ProviderId, string> = {
  mymemory: "https://mymemory.translated.net/doc/usagelimits.php",
  lingva: "https://github.com/thedaviddelta/lingva-translate#instances",
  libretranslate: "https://libretranslate.com/docs/",
  deepl: "https://developers.deepl.com/docs",
  microsoft: "https://learn.microsoft.com/en-us/azure/ai-services/translator/text-translation/reference/v3/translate",
};

/**
 * Describe the editable settings of one provider.
 * @param provider Provider to describe.
 */
function providerFields(provider: ProviderId) {
  return PROVIDER_FIELDS[provider].map((field) => {
    const stored = game.settings.get(MODULE_ID, field.key);
    const value = String(stored ?? "");
    const options =
      field.type === "priority"
        ? PROVIDER_PRIORITIES.map((priority) => ({
            value: String(priority),
            label: String(priority),
            selected: String(priority) === value,
          }))
        : Object.entries(field.choices ?? {}).map(([option, label]) => ({
            value: option,
            label: game.i18n.localize(label),
            selected: option === value,
          }));
    return {
      key: field.key,
      type: field.type,
      isChoice: field.type === "select",
      isCheckbox: field.type === "checkbox",
      isPriority: field.type === "priority",
      kind: (field.type === "checkbox" ? "boolean" : field.type === "priority" ? "number" : "string") as SettingKind,
      checked: Boolean(stored),
      label: translationKey(`Translation.Settings.${field.name}.Name`),
      hint: translationKey(`Translation.Settings.${field.name}.Hint`),
      note: field.type === "priority" ? translationKey(`Translation.Settings.${field.name}.Note`) : "",
      value,
      options,
      choices: Object.fromEntries(options.map((option) => [option.value, option.label])),
    };
  });
}

/** Render and update the per-client debug setting and the world provider. */
export class ModuleSettingsApplication extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-settings`,
    classes: [MODULE_ID],
    tag: "section",
    position: { width: 520, height: "auto" as const },
    window: { title: MODULE_TITLE, icon: "fa-solid fa-gears", resizable: false },
    actions: {
      /** Toggle the debug preference for this client. */
      toggleDebug: ModuleSettingsApplication.toggleDebug,
      /** Make the provider of the pressed button the active one. */
      selectProvider: ModuleSettingsApplication.selectProvider,
      /** Store the choice of the pressed button. */
      selectChoice: ModuleSettingsApplication.selectChoice,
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
    const providerLabel = game.i18n.localize(providerLabelKey(settings.provider));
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
        active: provider === settings.provider,
        enabled: settings.providers[provider].enabled,
        priority: settings.providers[provider].priority,
        requiresToken: providerRequiresToken(provider),
      })),
      activeProvider: {
        id: settings.provider,
        label: providerLabel,
        enabled: settings.providers[settings.provider].enabled,
        status: providerStatus(settings.provider, settings),
        docsUrl: PROVIDER_DOCS[settings.provider],
        docsLabel: game.i18n.format(translationKey("Application.Providers.DocsLabel"), { provider: providerLabel }),
        fields: providerFields(settings.provider),
      },
      chain: {
        enabled: settings.providerChain,
        order: enabledProviders(settings).map((provider) => ({
          id: provider,
          label: game.i18n.localize(providerLabelKey(provider)),
          priority: settings.providers[provider].priority,
        })),
      },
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
        providersSelect: translationKey("Application.Providers.Select"),
        providerReadOnly: translationKey("Application.Providers.ReadOnly"),
        providerDocs: translationKey("Application.Providers.Docs"),
        providerSettingsHint: translationKey("Application.Providers.SettingsHint"),
        chainTitle: translationKey("Application.Chain.Title"),
        chainHint: translationKey("Application.Chain.Hint"),
        chainLabel: translationKey("Application.Chain.Label"),
        chainOrder: translationKey("Application.Chain.Order"),
        chainEmpty: translationKey("Application.Chain.Empty"),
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

  /** Store the chosen value of a fixed list and refresh the window. */
  static async selectChoice(this: ModuleSettingsApplication, event: PointerEvent, target: HTMLElement) {
    event.preventDefault();
    const key = target.dataset.setting;
    const value = target.dataset.value;
    if (!key || value === undefined) return;
    await this.updateSetting(key, value);
  }

  /** Write the value of one provider field and refresh the window. */
  async updateSetting(key: string, value: string | boolean, kind: SettingKind = "string") {
    if (!game.user?.isGM) return;
    try {
      await game.settings.set(MODULE_ID, key, coerceValue(value, kind));
      await this.render({ force: false });
    } catch (error) {
      reportError("Updating a translation setting", error);
    }
  }

  /** Store the field the operator has just left. */
  onFieldChange = async (event: Event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) return;
    const key = target.dataset.setting;
    if (!key) return;
    const kind = (
      target instanceof HTMLInputElement && target.type === "checkbox" ? "boolean" : (target.dataset.kind ?? "string")
    ) as SettingKind;
    const value = target instanceof HTMLInputElement && target.type === "checkbox" ? target.checked : target.value;
    await this.updateSetting(key, value, kind);
  };

  /** Listen for the edits of the provider fields of the rendered window. */
  protected async _onRender(context: object, options: ApplicationRenderOptions) {
    await super._onRender(context, options);
    this.element?.removeEventListener("change", this.onFieldChange);
    this.element?.addEventListener("change", this.onFieldChange);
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
