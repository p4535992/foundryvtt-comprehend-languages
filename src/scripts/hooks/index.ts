import { failModuleInitialization, moduleApi } from "../api.ts";
import { logger, reportError } from "../logger.ts";
import { onInit } from "./init.ts";
import { onSetup } from "./setup.ts";
import { onReady } from "./ready.ts";

let registered = false;

async function runStage(name: string, handler: () => void | Promise<void>) {
  if (moduleApi.status === "failed") return;
  try {
    await handler();
    logger.debug(`Lifecycle stage completed: ${name}`);
  } catch (error) {
    failModuleInitialization(error);
    reportError(`Initialization (${name})`, error);
  }
}

/**
 * Register the one-time init, setup, and ready callbacks for this client. Repeated calls leave the
 * existing callbacks in place.
 */
export function registerHooks() {
  if (registered) return;
  registered = true;

  Hooks.once("init", () => runStage("init", onInit));
  Hooks.once("setup", () => runStage("setup", onSetup));
  Hooks.once("ready", () => runStage("ready", onReady));
}
