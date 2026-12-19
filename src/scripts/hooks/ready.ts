import { markModuleReady, moduleApi } from "../api.ts";
import { MODULE_ID, MODULE_PATH } from "../constants.ts";
import { registerModuleSocket } from "../module-registry.ts";
import { moduleSocket } from "../socket/module-socket.ts";

/** Load the settings template, activate the socket, and notify listeners that the module API is ready. */
export async function onReady() {
  await foundry.applications.handlebars.loadTemplates([`${MODULE_PATH}/templates/module-settings.hbs`]);
  moduleSocket.activate();
  try {
    registerModuleSocket(moduleSocket);
  } catch (error) {
    moduleSocket.deactivate();
    throw error;
  }
  markModuleReady();
  Hooks.callAll(`${MODULE_ID}.ready`, moduleApi);
}
