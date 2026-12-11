import type { ModuleApi } from "../../.generated/types/scripts/api.js";

/** Compile an integration against the declarations emitted by the template. */
export async function checkConsumer(api: ModuleApi) {
  const ready = await api.whenReady;
  const version: string = ready.getStatus().version;
  const active: boolean = ready.socket.active;
  await ready.socket.compat.executeForUsers("getStatus", ["user-id"]);
  // @ts-expect-error Native recipients have string IDs.
  await ready.socket.executeAsUser("getStatus", 17);
  // @ts-expect-error Native payloads must be JSON objects or arrays.
  await ready.socket.executeAsGM("getStatus", true);
  const translated = await ready.translate("JournalEntry.abc", { inPlace: true });
  const text: string = await ready.translateText("Hello", { targetLanguage: "DE" });
  // @ts-expect-error In-place translation is a boolean.
  await ready.translate("JournalEntry.abc", { inPlace: "yes" });
  return { active, version, translated, text };
}
