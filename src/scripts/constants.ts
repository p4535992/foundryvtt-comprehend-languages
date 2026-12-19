export const MODULE_ID = "comprehend-languages";
export const MODULE_TITLE = "Comprehend Languages";
export const MODULE_VERSION = "14.0.2";
export const MODULE_PATH = `modules/${MODULE_ID}`;

/** Read the installed module version, falling back to the version bundled with this build. */
export function getModuleVersion() {
  return globalThis.game?.modules?.get(MODULE_ID)?.version ?? MODULE_VERSION;
}

/**
 * Build a Foundry translation key in this module's namespace.
 *
 * @param key - Translation path relative to the module ID.
 */
export function translationKey(key: string) {
  return `${MODULE_ID}.${key}`;
}
