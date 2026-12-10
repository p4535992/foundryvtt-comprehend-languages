import type Config from "@client/config.mjs";
import type { RegisteredModule } from "./scripts/module-registry.ts";
import type { QueryReceiver } from "./scripts/socket/module-socket.ts";
import type { WrapperImplementation } from "./scripts/lib/libwrapper-shim.ts";
import type { MODULE_ID } from "./scripts/constants.ts";

type CoreGame = InstanceType<typeof foundry.Game>;
type CoreConfig = Config<
  AmbientLightDocument<Scene | null>,
  ActiveEffect<Actor | Item | null>,
  Actor,
  ActorDelta<TokenDocument | null>,
  typeof ui.chat,
  ChatMessage,
  Combat,
  Combatant,
  typeof ui.combat,
  typeof ui.compendium,
  typeof ui.hotbar,
  Item,
  Macro,
  RegionDocument,
  RegionBehavior,
  TileDocument<Scene | null>,
  TokenDocument,
  WallDocument<Scene | null>,
  Scene,
  User,
  InstanceType<typeof foundry.canvas.groups.EffectsCanvasGroup>
>;

declare global {
  var game: {
    modules: { get(id: typeof MODULE_ID): RegisteredModule | undefined } & CoreGame["modules"];
    i18n: CoreGame["i18n"] & { format(key: string, data: Record<string, string>): string };
  } & Omit<CoreGame, "modules" | "i18n">;
  var ui: typeof import("@client/ui.mjs");
  var CONFIG: Omit<CoreConfig, "queries"> & { queries: CoreConfig["queries"] & Record<string, QueryReceiver> };
  var canvas: InstanceType<typeof foundry.canvas.Canvas>;
  var libWrapper: WrapperImplementation | undefined;
}
