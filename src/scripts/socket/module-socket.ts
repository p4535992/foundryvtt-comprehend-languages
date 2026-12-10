/**
 * Dispatch native Foundry user queries and authorize incoming actions.
 * @module
 */

import { MODULE_ID } from "../constants.ts";
import { SocketlibProxy } from "./socketlib-proxy.ts";

/** A finite JSON value that can cross the Foundry query transport. */
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
/** A native query accepts a JSON object or array as its payload. */
export type SocketPayload = JsonValue[] | { [key: string]: JsonValue };
/** Return a JSON result for a payload and the authenticated caller. */
export type SocketHandler = (payload: SocketPayload, context: { user: User }) => JsonValue | Promise<JsonValue>;
/** Allow a query only when the policy resolves to true for its sender and payload. */
export type Authorize = (user: User, payload: SocketPayload) => boolean | Promise<boolean>;
/** Sender supplied to a query receiver by Foundry. */
export interface QueryContext {
  user?: string | { id: string };
}
/** Receive a transport payload and resolve its JSON result. */
export type QueryReceiver = (payload: unknown, context?: QueryContext) => Promise<JsonValue>;
/** Individual fulfilled or rejected outcomes keyed by the receiving users. */
export type QueryResults = Map<User, PromiseSettledResult<unknown>>;
/** World users used to select and validate native query recipients. */
export type SocketGame = Pick<InstanceType<typeof foundry.Game>, "user" | "users">;
/** Optional client timeout in milliseconds. */
export type QueryOptions = { timeout?: number };
type Request = { game: SocketGame; name: string; options: QueryOptions };
/** Foundry user class that dispatches multi-user queries. */
export interface QueryClass {
  /** Fan out a native query and collect one settled result per recipient. */
  queryMany(targets: User[], name: string, payload: SocketPayload, options: QueryOptions): Promise<QueryResults>;
}
interface Registration {
  name: string;
  registry: Record<string, QueryReceiver>;
  receiver: QueryReceiver;
  handler: SocketHandler;
  authorize: Authorize;
  descriptor?: PropertyDescriptor;
}
/** Environment bindings and default timeout for the native service. */
export interface SocketConfig {
  moduleId?: string;
  /** Resolve the active world and its users. */
  getGame?: () => SocketGame;
  /** Return the Foundry query registry used for registration. */
  getConfig?: () => { queries: Record<string, QueryReceiver> };
  /** Resolve the User class that implements multi-user queries. */
  getUserClass?: () => QueryClass | undefined;
  timeout?: number;
}

const MAX_TIMEOUT = 2_147_483_647;
/** Default to accepting only authenticated GM senders. */
const allowGM = (user: User) => user.isGM === true;

/** Validate a finite timeout in milliseconds. */
function validateTimeout(timeout: number) {
  if (!Number.isFinite(timeout) || timeout <= 0 || timeout > MAX_TIMEOUT) {
    throw new TypeError(`Socket timeout must be a positive number no greater than ${MAX_TIMEOUT} milliseconds.`);
  }
  return timeout;
}

/** Validate an action before using its namespaced query key. */
function validateAction(action: string) {
  if (typeof action !== "string" || !/^[A-Za-z][A-Za-z0-9_-]*$/u.test(action)) {
    throw new TypeError(
      "Socket action must start with a letter and contain only letters, digits, underscores, or hyphens.",
    );
  }
}

/** Reject cycles, class instances and values outside the JSON data model. */
function validateJson(value: unknown, ancestors = new Set<object>()): asserts value is JsonValue {
  if (value === null || typeof value === "string" || typeof value === "boolean") return;
  if (typeof value === "number" && Number.isFinite(value)) return;
  if (
    typeof value !== "object" ||
    ancestors.has(value) ||
    (!Array.isArray(value) && ![Object.prototype, null].includes(Object.getPrototypeOf(value))) ||
    Object.getOwnPropertySymbols(value).length
  ) {
    throw new TypeError("Socket data must contain only JSON values, without cycles or class instances.");
  }
  ancestors.add(value);
  for (const item of Array.isArray(value) ? value : Object.values(value)) validateJson(item, ancestors);
  ancestors.delete(value);
}

/** Require a JSON object or array suitable for a native query. */
function validatePayload(payload: unknown): asserts payload is SocketPayload {
  if (payload === null || typeof payload !== "object") {
    throw new TypeError("Socket payload must be a JSON object or array.");
  }
  validateJson(payload);
}

/** Check that the registry entry still has its original receiver and descriptor. */
function ownsQuery(registration: Registration | undefined): registration is Registration {
  if (!registration?.descriptor) return false;
  const current = Object.getOwnPropertyDescriptor(registration.registry, registration.name);
  const original = registration.descriptor;
  return Boolean(
    current &&
    "value" in current &&
    current.value === registration.receiver &&
    current.configurable &&
    current.configurable === original.configurable &&
    current.enumerable === original.enumerable &&
    current.writable === original.writable,
  );
}

/** Register and dispatch namespaced actions over Foundry's native user queries. */
export class ModuleSocket {
  #moduleId;
  #getGame;
  #getConfig;
  #getUserClass;
  #timeout;
  #active = false;
  #compat?: SocketlibProxy;
  #registrations = new Map<string, Registration>();

  /** Configure the native transport and its default timeout. */
  constructor({
    moduleId = MODULE_ID,
    getGame = () => globalThis.game,
    getConfig = () => globalThis.CONFIG,
    getUserClass = () => globalThis.foundry?.documents?.User as (typeof User & QueryClass) | undefined,
    timeout = 10_000,
  }: SocketConfig = {}) {
    if (typeof moduleId !== "string" || !/^[a-z][a-z0-9-]*$/u.test(moduleId)) {
      throw new TypeError("Socket module id must be a lowercase module identifier.");
    }
    if (![getGame, getConfig, getUserClass].every((getter) => typeof getter === "function")) {
      throw new TypeError("Socket environment getters must be functions.");
    }
    this.#moduleId = moduleId;
    this.#getGame = getGame;
    this.#getConfig = getConfig;
    this.#getUserClass = getUserClass;
    this.#timeout = validateTimeout(timeout);
  }

  /** Identify the transport used for delivery. */
  get provider() {
    return "foundry";
  }

  /** Whether the shared transport accepts queries. */
  get active() {
    return this.#active;
  }

  /** Access the cached positional compatibility adapter. */
  get compat() {
    return (this.#compat ??= new SocketlibProxy(this, { getGame: this.#getGame }));
  }

  /** Install a receiver on this client. Its authorization policy must resolve to true. */
  register(action: string, handler: SocketHandler, { authorize = allowGM }: { authorize?: Authorize } = {}) {
    validateAction(action);
    if (typeof handler !== "function" || typeof authorize !== "function") {
      throw new TypeError("Socket handlers and authorization policies must be functions.");
    }
    const registry = this.#getConfig()?.queries;
    if (!registry || typeof registry !== "object") throw new Error("Foundry's query registry is unavailable.");
    const name = `${this.#moduleId}.${action}`;
    const existing = this.#registrations.get(action);
    if (existing) {
      if (
        existing.handler === handler &&
        existing.authorize === authorize &&
        existing.registry === registry &&
        ownsQuery(existing)
      )
        return this;
      throw new Error(`Socket action is already registered or its registration was replaced: ${action}`);
    }
    if (name in registry) throw new Error(`Foundry query is already registered: ${name}`);
    /** Dispatch a native query using the caller supplied by core. */
    const receiver: QueryReceiver = (payload, context) => this.#receive(action, payload, context);
    registry[name] = receiver;
    const descriptor = Object.getOwnPropertyDescriptor(registry, name);
    this.#registrations.set(action, { name, registry, receiver, handler, authorize, descriptor });
    return this;
  }

  /** Allow dispatch and receipt after startup. */
  activate() {
    this.#active = true;
    return this;
  }

  /** Suspend query dispatch and receipt. */
  deactivate() {
    this.#active = false;
    return this;
  }

  /** Determine whether this service still owns the specified handler. */
  ownsRegistration(action: string, handler: SocketHandler) {
    const registration = this.#registrations.get(action);
    return Boolean(registration && registration.handler === handler && ownsQuery(registration));
  }

  /** Remove a tracked action, preserving replacements owned by other registrations. */
  unregister(action: string) {
    validateAction(action);
    const registration = this.#registrations.get(action);
    if (!registration) return false;
    if (ownsQuery(registration)) {
      delete registration.registry[registration.name];
    }
    this.#registrations.delete(action);
    return true;
  }

  /** Release the adapter and the registrations owned by this service. */
  dispose() {
    this.#compat?.dispose();
    this.deactivate();
    for (const action of this.#registrations.keys()) this.unregister(action);
  }

  /** Resolve an action whose registered receiver still belongs to this service. */
  #registration(action: string) {
    validateAction(action);
    const registration = this.#registrations.get(action);
    if (!ownsQuery(registration)) {
      throw new Error(`Socket action is not registered by this service: ${action}`);
    }
    return registration;
  }

  /** Resolve the active game and its users. */
  #game() {
    if (!this.#active) throw new Error("Socket service is not active.");
    const game = this.#getGame();
    if (!game?.users || typeof game.users.get !== "function") throw new Error("Foundry users are unavailable.");
    return game;
  }

  /** Require an existing active user for the specified role in a query. */
  #user(game: SocketGame, id: unknown, label: string) {
    const user = typeof id === "string" && id ? game.users.get(id) : undefined;
    if (!user) throw new Error(`${label} is missing or unknown.`);
    if (!user.active) throw new Error(`${label} is not active.`);
    return user;
  }

  /** Authorize the canonical sender, invoke the receiver and validate its result. */
  async #receive(action: string, payload: unknown, { user: contextUser }: QueryContext = {}) {
    const game = this.#game();
    const registration = this.#registration(action);
    const user = this.#user(game, typeof contextUser === "string" ? contextUser : contextUser?.id, "Query sender");
    validatePayload(payload);
    if ((await registration.authorize(user, payload)) !== true) {
      throw new Error(`Query sender is not authorized for socket action: ${action}`);
    }
    // Payload fields never override the canonical User supplied through core's query context.
    const result = await registration.handler(payload, { user });
    validateJson(result);
    return result;
  }

  /** Validate the action, sender permission, payload and timeout. */
  #prepare(action: string, payload: SocketPayload, options: QueryOptions): Request {
    const game = this.#game();
    const { name } = this.#registration(action);
    validatePayload(payload);
    if (!options || typeof options !== "object" || Array.isArray(options)) {
      throw new TypeError("Socket options must be an object.");
    }
    const timeout = validateTimeout(options.timeout === undefined ? this.#timeout : options.timeout);
    const user = this.#user(game, game.user?.id, "Current user");
    if (typeof user.can !== "function" || !user.can("QUERY_USER")) {
      throw new Error("The current user does not have the QUERY_USER permission.");
    }
    return { game, name, options: { timeout } };
  }

  /** Send one query to an active user. */
  #query(request: Request, userId: string, payload: SocketPayload) {
    const target = this.#user(request.game, userId, "Query target");
    if (typeof target.query !== "function") throw new Error("Native Foundry User queries are unavailable.");
    // Self-targets also use core's query path; no local authorization or timeout bypass.
    return target.query(request.name, payload, request.options);
  }

  /** Query a specified active user with the caller's authority. */
  async executeAsUser(action: string, userId: string, payload: SocketPayload = {}, options: QueryOptions = {}) {
    return this.#query(this.#prepare(action, payload, options), userId, payload);
  }

  /** Send one query to the active primary GM. */
  async executeAsGM(action: string, payload: SocketPayload = {}, options: QueryOptions = {}) {
    const request = this.#prepare(action, payload, options);
    const gm = request.game.users.activeGM;
    if (!gm?.active || !gm.isGM) throw new Error("No active GM is available for the socket action.");
    return this.#query(request, gm.id, payload);
  }

  /** Query deduplicated recipients and keep their individual outcomes. */
  #queryMany(
    request: Request,
    userIds: Iterable<string>,
    payload: SocketPayload,
  ): QueryResults | Promise<QueryResults> {
    if (!userIds || typeof userIds === "string" || typeof userIds[Symbol.iterator] !== "function") {
      throw new TypeError("Socket user ids must be an iterable of user identifiers.");
    }
    const targets = [...new Set(userIds)].map((id) => this.#user(request.game, id, "Query target"));
    if (!targets.length) return new Map<User, PromiseSettledResult<unknown>>();
    const UserClass = this.#getUserClass();
    if (typeof UserClass?.queryMany !== "function") throw new Error("Native Foundry User.queryMany is unavailable.");
    return UserClass.queryMany(targets, request.name, payload, request.options);
  }

  /** Query the specified active users and retain results by user. */
  async executeForUsers(
    action: string,
    userIds: Iterable<string>,
    payload: SocketPayload = {},
    options: QueryOptions = {},
  ) {
    return this.#queryMany(this.#prepare(action, payload, options), userIds, payload);
  }

  /** Query the selected audience of active users and retain results by user. */
  async executeForEveryone(action: string, payload: SocketPayload = {}, options: QueryOptions = {}) {
    const request = this.#prepare(action, payload, options);
    const ids = request.game.users.filter((user) => user.active).map((user) => user.id);
    return this.#queryMany(request, ids, payload);
  }

  /** Query the selected audience of active users and retain results by user. */
  async executeForOthers(action: string, payload: SocketPayload = {}, options: QueryOptions = {}) {
    const request = this.#prepare(action, payload, options);
    const ids = request.game.users
      .filter((user) => user.active && user.id !== request.game.user.id)
      .map((user) => user.id);
    return this.#queryMany(request, ids, payload);
  }
}

// Importing the module does not inspect Foundry globals or register any remote operations.
/** Shared native transport used by the registered macro API. */
export const moduleSocket = new ModuleSocket();
