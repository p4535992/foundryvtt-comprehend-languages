/**
 * Render the client diagnostics window.
 * @module
 */

import type { ApplicationRenderOptions } from "@client/applications/_types.mjs";
import { getModuleVersion, MODULE_ID, MODULE_PATH, MODULE_TITLE, translationKey } from "../constants.ts";
import { reportError } from "../logger.ts";
import { getDebugEnabled, getIssueTrackerUrl, setDebugEnabled } from "../settings.ts";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** Render and update the per-client debug setting. */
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
    },
  };

  static PARTS = {
    content: { template: `${MODULE_PATH}/templates/module-settings.hbs` },
  };

  /** Prepare the version, labels and debug state for the settings template. */
  async _prepareContext(options: ApplicationRenderOptions) {
    const context = await super._prepareContext(options);
    const enabled = getDebugEnabled();
    return {
      ...context,
      moduleTitle: MODULE_TITLE,
      version: getModuleVersion(),
      icon: `${MODULE_PATH}/assets/module-icon.svg`,
      enabled,
      issueTrackerUrl: getIssueTrackerUrl(),
      labels: {
        title: translationKey("Application.Title"),
        description: translationKey("Application.Description"),
        setting: translationKey("Application.DebugLabel"),
        status: translationKey(enabled ? "Application.Enabled" : "Application.Disabled"),
        toggle: translationKey(enabled ? "Application.DisableDebug" : "Application.EnableDebug"),
        reportIssue: translationKey("Settings.ReportIssue"),
        note: translationKey("Application.Note"),
      },
    };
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
