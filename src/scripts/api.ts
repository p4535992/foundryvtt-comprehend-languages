/**
 * Expose the client API and track its initialization.
 * @module
 */

import type { ModuleSettingsApplication } from "./applications/module-settings.ts";
import { getModuleVersion, MODULE_ID, MODULE_TITLE } from "./constants.ts";
import type { TranslationOptions, TranslationOutcome } from "./features/translation/api-translation.ts";
import { moduleSocket } from "./socket/module-socket.ts";

/** Options and outcome of a translation requested through the module API. */
export type { TranslationOptions, TranslationOutcome };

/** Expose module readiness, configuration, translation, and the query service. */
export class ModuleApi {
  #status: "initializing" | "ready" | "failed" = "initializing";
  #error: Error | null = null;
  #whenReady: Promise<this>;
  #resolveReady!: (api: this) => void;
  #rejectReady!: (error: Error) => void;
  #opening: Promise<ModuleSettingsApplication> | null = null;
  #openApplication;
  #socket;
  #translateDocument;
  #translateText;

  /** Create the lifecycle controller and its readiness promise. */
  constructor({
    openApplication = openModuleSettings,
    socket = moduleSocket,
    translateDocument = translateDocumentByUuid,
    translateText = translateTextFragment,
  } = {}) {
    this.#openApplication = openApplication;
    this.#socket = socket;
    this.#translateDocument = translateDocument;
    this.#translateText = translateText;
    this.#whenReady = new Promise<this>((resolve, reject) => {
      this.#resolveReady = resolve;
      this.#rejectReady = reject;
    });
    // Startup reports failures even when no external consumer is waiting yet.
    void this.#whenReady.catch(() => {});
  }

  /** Foundry package identifier. */
  get id() {
    return MODULE_ID;
  }

  /** Display title of the installed module. */
  get title() {
    return MODULE_TITLE;
  }

  /** Installed manifest version. */
  get version() {
    return getModuleVersion();
  }

  /** Whether initialization completed successfully. */
  get ready() {
    return this.#status === "ready";
  }

  /** Current lifecycle state. */
  get status() {
    return this.#status;
  }

  /** Startup error recorded when initialization failed. */
  get error() {
    return this.#error;
  }

  /** Wait for this API instance, or reject with its startup error. */
  get whenReady() {
    return this.#whenReady;
  }

  /** The shared native Foundry query service. */
  get socket() {
    return this.#socket;
  }

  /** Read serializable diagnostics for this client. */
  getStatus() {
    return {
      id: this.id,
      title: this.title,
      version: this.version,
      ready: this.ready,
      status: this.status,
      socketActive: this.#socket?.active ?? false,
      socketProvider: this.#socket?.active ? this.#socket.provider : null,
    };
  }

  /** Render the client settings window, sharing any pending render. */
  async open() {
    await this.#whenReady;
    this.#opening ??= Promise.resolve().then(this.#openApplication);
    const operation = this.#opening;
    try {
      return await operation;
    } finally {
      if (this.#opening === operation) this.#opening = null;
    }
  }

  /** Render the client settings window, sharing any pending render. */
  openSettings() {
    return this.open();
  }

  /**
   * Translate the document a UUID names, without opening its sheet.
   * A journal page UUID translates the entry that owns the page.
   * @param uuid UUID of a journal entry, a journal page, an item, or an actor.
   * @param options Overrides of the stored preferences.
   * @returns The outcome of the run, or null when the document has nothing to translate.
   */
  async translate(uuid: string, options: TranslationOptions = {}): Promise<TranslationOutcome | null> {
    await this.#whenReady;
    return this.#translateDocument(uuid, options);
  }

  /**
   * Translate a text or HTML fragment with the stored preferences.
   * @param text Text or HTML fragment to translate.
   * @param options Overrides of the stored preferences.
   * @returns The translated fragment, or the input when it has no text.
   */
  async translateText(text: string, options: TranslationOptions = {}): Promise<string> {
    await this.#whenReady;
    return this.#translateText(text, options);
  }

  /**
   * Resolve the readiness promise after initialization completes.
   * @internal
   */
  _markReady() {
    if (this.#status !== "initializing") return;
    this.#status = "ready";
    this.#resolveReady(this);
  }

  /**
   * Reject readiness and retain the startup failure.
   * @internal
   */
  _failInitialization(error: unknown) {
    if (this.#status !== "initializing") return;
    this.#error = error instanceof Error ? error : new Error(String(error));
    this.#status = "failed";
    this.#rejectReady(this.#error);
  }
}

let settingsApplication: ModuleSettingsApplication | undefined;

/** Create or reuse the module settings application. */
async function openModuleSettings() {
  if (!settingsApplication) {
    const { ModuleSettingsApplication } = await import("./applications/module-settings.ts");
    settingsApplication = new ModuleSettingsApplication();
  }
  await settingsApplication.render({ force: true });
  return settingsApplication;
}

/**
 * Translate a document through the translation feature, loaded on demand.
 * @param uuid UUID of the document to translate.
 * @param options Overrides of the stored preferences.
 */
async function translateDocumentByUuid(uuid: string, options?: TranslationOptions) {
  const { translateDocumentByUuid: translate } = await import("./features/translation/api-translation.ts");
  return translate(uuid, options);
}

/**
 * Translate a text fragment through the translation feature, loaded on demand.
 * @param text Text or HTML fragment to translate.
 * @param options Overrides of the stored preferences.
 */
async function translateTextFragment(text: string, options?: TranslationOptions) {
  const { translateTextFragment: translate } = await import("./features/translation/api-translation.ts");
  return translate(text, options);
}

/** Shared macro interface registered on the installed Foundry module. */
export const moduleApi = new ModuleApi();
/** Complete the shared API's startup. */
export const markModuleReady = () => moduleApi._markReady();
/** Record a failure in the shared API. */
export const failModuleInitialization = (error: unknown) => moduleApi._failInitialization(error);
