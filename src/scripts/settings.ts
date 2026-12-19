import { MODULE_ID, translationKey } from "./constants.ts";
import { registerResetMenu } from "./settings-reset.ts";
import { configureLogging } from "./logger.ts";

export const SETTING_KEYS = Object.freeze({
  debug: "debug",
});

/** Read the issue tracker from the installed module's manifest. */
export function getIssueTrackerUrl() {
  const url = URL.parse(game.modules.get(MODULE_ID)?.bugs ?? "");
  return url?.protocol === "https:" || url?.protocol === "http:" ? url.href : null;
}

/** Add a read-only link beside this module's registered settings. */
function addIssueTrackerLink(_app: unknown, element: HTMLElement) {
  const settings =
    element.querySelector(`[name="${MODULE_ID}.${SETTING_KEYS.debug}"]`)?.closest(".form-group")?.parentElement ??
    element.querySelector(`.tab[data-tab="${MODULE_ID}"]`);
  if (!settings || settings.querySelector(`[id="${MODULE_ID}-issue-tracker"]`)) return;

  const href = getIssueTrackerUrl();
  if (!href) return;

  const link = document.createElement("a");
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = game.i18n.localize(translationKey("Settings.ReportIssue"));

  const row = document.createElement("div");
  row.id = `${MODULE_ID}-issue-tracker`;
  row.className = "form-group";
  row.append(link);
  settings.append(row);
}

/**
 * Add a button that opens the provider window at the top of this module's
 * settings, so the provider panel is reachable without the console.
 */
function addProviderButton(_app: unknown, element: HTMLElement) {
  const settings = element.querySelector(`.tab[data-tab="${MODULE_ID}"]`);
  if (!settings || settings.querySelector(`[id="${MODULE_ID}-providers"]`)) return;

  const icon = document.createElement("i");
  icon.className = "fa-solid fa-gears";
  icon.setAttribute("aria-hidden", "true");

  const button = document.createElement("button");
  button.type = "button";
  button.id = `${MODULE_ID}-providers`;
  button.dataset.tooltip = game.i18n.localize(translationKey("Application.Providers.ConfigureHint"));
  button.append(icon, ` ${game.i18n.localize(translationKey("Application.Providers.Configure"))}`);
  button.addEventListener("click", () => {
    const api = game.modules.get(MODULE_ID)?.api as { openSettings?: () => Promise<unknown> } | undefined;
    void api?.openSettings?.();
  });

  const row = document.createElement("div");
  row.className = "form-group";
  row.append(button);
  settings.prepend(row);
}

/** Register the client debug preference, reset menu, and issue tracker link. */
export function registerSettings() {
  game.settings.register(MODULE_ID, SETTING_KEYS.debug, {
    name: translationKey("Settings.Debug.Name"),
    hint: translationKey("Settings.Debug.Hint"),
    scope: "client",
    config: true,
    type: Boolean,
    default: false,
    onChange: (debug) => configureLogging({ debug: Boolean(debug) }),
  });
  registerResetMenu();
  Hooks.on("renderSettingsConfig", addProviderButton);
  Hooks.on("renderSettingsConfig", addIssueTrackerLink);
}

/** Apply the saved debug preference to the logger after Foundry has registered the settings. */
export function initializeSettings() {
  // Stored settings become readable during setup, after registration in init.
  configureLogging({ debug: getDebugEnabled() });
}

/** Read the current client's debug preference. */
export function getDebugEnabled() {
  return Boolean(game.settings.get(MODULE_ID, SETTING_KEYS.debug));
}

/**
 * Save the debug preference for the current client.
 *
 * @param enabled - Whether to enable module debug messages.
 */
export async function setDebugEnabled(enabled: boolean) {
  if (typeof enabled !== "boolean") throw new TypeError("The debug setting must be a boolean.");
  return game.settings.set(MODULE_ID, SETTING_KEYS.debug, enabled);
}
