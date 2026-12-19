import { MODULE_ID, translationKey } from "./constants.ts";

let debugEnabled = false;

/**
 * Control whether this client writes debug messages to the browser console.
 *
 * @param options - Enable debug output with `debug: true`.
 */
export function configureLogging({ debug = false } = {}) {
  debugEnabled = Boolean(debug);
}

export const logger = Object.freeze({
  /**
   * Write a module-prefixed debug message when client debugging is enabled.
   *
   * @param values - Values to forward to the browser console.
   */
  debug(...values: unknown[]) {
    if (debugEnabled) console.debug(`${MODULE_ID} |`, ...values);
  },
  /**
   * Write a module-prefixed informational message.
   *
   * @param values - Values to forward to the browser console.
   */
  info(...values: unknown[]) {
    console.info(`${MODULE_ID} |`, ...values);
  },
  /**
   * Write a module-prefixed warning.
   *
   * @param values - Values to forward to the browser console.
   */
  warn(...values: unknown[]) {
    console.warn(`${MODULE_ID} |`, ...values);
  },
  /**
   * Write a module-prefixed error.
   *
   * @param values - Values to forward to the browser console.
   */
  error(...values: unknown[]) {
    console.error(`${MODULE_ID} |`, ...values);
  },
});

/**
 * Log an operation failure and optionally show a localized Foundry notification.
 *
 * @param operation - Name of the operation to display.
 * @param error - Original failure to log.
 * @param options - Set `notify` to false for console-only reporting.
 */
export function reportError(operation: string, error: unknown, { notify = true } = {}) {
  logger.error(operation, error);
  if (!notify) return;

  let message = `${MODULE_ID}: ${operation} failed. See the console for details.`;
  try {
    const key = translationKey("Errors.Operation");
    const localized = globalThis.game?.i18n?.format?.(key, { operation });
    if (typeof localized === "string" && localized !== key) message = localized;
  } catch (localizationError) {
    logger.debug("Could not localize the error notification.", localizationError);
  }

  try {
    globalThis.ui?.notifications?.error?.(message);
  } catch (notificationError) {
    // Error reporting must not hide the original failure during early startup.
    logger.warn("Could not display the error notification.", notificationError);
  }
}
