export const MODULE_ID = "comprehend-languages";
export const MODULE_TITLE = "Comprehend Languages";
export const MODULE_VERSION = "14.0.1";
export const MODULE_PATH = `modules/${MODULE_ID}`;

export function getModuleVersion() {
  return globalThis.game?.modules?.get(MODULE_ID)?.version ?? MODULE_VERSION;
}

export function translationKey(key: string) {
  return `${MODULE_ID}.${key}`;
}
