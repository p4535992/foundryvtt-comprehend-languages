import { initializeSettings } from "../settings.ts";
import { registerConfiguredWrappers } from "../wrappers.ts";

/** Apply the saved client settings and install configured method wrappers during setup. */
export function onSetup() {
  initializeSettings();
  registerConfiguredWrappers();
}
