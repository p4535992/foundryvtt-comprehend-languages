import { MODULE_ID } from "./constants.ts";

/** Add module-specific view helpers to this registry. Foundry calls init before rendering application parts. */
export class HandlebarsHelpers {
  static helpers: typeof Handlebars.helpers = {};

  /**
   * Register the configured Handlebars helpers under module-prefixed names. A conflicting registration
   * raises an error.
   */
  static register() {
    const helpers = Object.entries(this.helpers);
    if (!helpers.length) return;

    const scoped = Object.fromEntries(
      helpers.map(([name, helper]) => {
        const key = `${MODULE_ID}-${name}`;
        const existing = Handlebars.helpers[key];
        if (existing && existing !== helper) throw new Error(`Handlebars helper already registered: ${key}`);
        return [key, helper];
      }),
    );
    Handlebars.registerHelper(scoped);
  }
}
