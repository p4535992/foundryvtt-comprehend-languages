import { initializeSettings } from "../settings.ts";
import { registerConfiguredWrappers } from "../wrappers.ts";

export function onSetup() {
  initializeSettings();
  registerConfiguredWrappers();
}
