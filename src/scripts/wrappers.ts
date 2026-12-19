import { MODULE_ID, translationKey } from "./constants.ts";
import {
  getLibWrapper,
  type WrapperImplementation,
  type WrapperOptions,
  type WrapperType,
} from "./lib/libwrapper-shim.ts";
import { logger } from "./logger.ts";

// Add deliberate module integrations here. The starter patches nothing by default.
// Each entry has { target, wrapper, type: "WRAPPER", options: {} }.
type Wrapper = Parameters<WrapperImplementation["register"]>[2];
interface WrapperDefinition {
  target: string;
  wrapper: Wrapper;
  type?: WrapperType;
  options?: WrapperOptions;
}
const definitions: WrapperDefinition[] = [];
let fallbackWarningScheduled = false;

function warnAboutFallback() {
  if (fallbackWarningScheduled) return;
  fallbackWarningScheduled = true;
  logger.warn("Using the basic libWrapper fallback. Enable libWrapper for better compatibility.");

  const notify = () => {
    if (game.user?.isGM) {
      ui.notifications.warn(game.i18n.localize(translationKey("Warnings.LibWrapperFallback")));
    }
  };
  if (game.ready) notify();
  else Hooks.once("ready", notify);
}

/**
 * Register a method or accessor wrapper under this module's ID.
 *
 * @param target - Global property path understood by libWrapper.
 * @param wrapper - Callback invoked for the target.
 * @param type - Registration mode, defaulting to `WRAPPER`.
 * @param options - Binding and chaining options passed to the selected implementation.
 * @returns The registration result from the active implementation.
 */
export function registerWrapper(
  target: string,
  wrapper: Wrapper,
  type: WrapperType = "WRAPPER",
  options: WrapperOptions = {},
) {
  const implementation = getLibWrapper();
  const registration = implementation.register(MODULE_ID, target, wrapper, type, options);
  if (implementation.is_fallback) warnAboutFallback();
  return registration;
}

/** Register each wrapper declared in the module's definitions list during setup. */
export function registerConfiguredWrappers() {
  for (const { target, wrapper, type, options } of definitions) {
    registerWrapper(target, wrapper, type, options);
  }
}
