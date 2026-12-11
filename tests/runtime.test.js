import { HandlebarsHelpers } from "../src/scripts/handlebars-helpers.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { ModuleApi, moduleApi } from "../src/scripts/api.ts";
import { onInit } from "../src/scripts/hooks/init.ts";
import { onSetup } from "../src/scripts/hooks/setup.ts";
import { onReady } from "../src/scripts/hooks/ready.ts";
import { MODULE_ID, MODULE_PATH, MODULE_TITLE, translationKey } from "../src/scripts/constants.ts";
import { moduleSocket } from "../src/scripts/socket/module-socket.ts";
import { getLibWrapper, LibWrapperFallback } from "../src/scripts/lib/libwrapper-shim.ts";
import { configureLogging, reportError } from "../src/scripts/logger.ts";

function createApiController(openApplication) {
  const api = new ModuleApi({ openApplication, socket: null });
  return {
    api,
    markReady: () => api._markReady(),
    fail: (error) => api._failInitialization(error),
  };
}

test("lifecycle exposes the public API and active socket after services are ready", async (t) => {
  const previousGame = globalThis.game;
  const previousConfig = globalThis.CONFIG;
  const previousFoundry = globalThis.foundry;
  const previousHooks = globalThis.Hooks;
  let phase = "init";
  const registered = [];
  const registeredKeybindings = [];
  const reads = [];
  const loadedTemplates = [];
  const emitted = [];
  const source = { socket: true, version: "14.0.0" };
  const installedModule = { ...source, toObject: () => ({ ...source }), toJSON: () => ({ ...source }) };
  const user = { id: "current-user", active: true, isGM: false, can: () => true };
  globalThis.game = {
    modules: new Map([[moduleApi.id, installedModule]]),
    user,
    users: new Map([[user.id, user]]),
    settings: {
      registerMenu(namespace, key) {
        assert.equal(phase, "init");
        assert.equal(namespace, MODULE_ID);
        assert.equal(key, "resetDefaults");
      },
      register(namespace, key) {
        assert.equal(phase, "init");
        registered.push({ namespace, key });
      },
      get(namespace, key) {
        if (phase === "init") throw new Error("Settings storage is unavailable during init.");
        reads.push({ namespace, key, phase });
        return false;
      },
    },
    keybindings: {
      register(namespace, action) {
        assert.equal(phase, "init");
        registeredKeybindings.push({ namespace, action });
      },
    },
  };
  globalThis.CONFIG = { queries: {} };
  globalThis.foundry = {
    applications: {
      api: { DialogV2: class {} },
      handlebars: { loadTemplates: async (templates) => loadedTemplates.push(...templates) },
    },
  };
  const renderHooks = new Map();
  globalThis.Hooks = {
    on: (name, handler) => renderHooks.set(name, handler),
    callAll: (...args) => emitted.push(args),
  };
  t.after(() => {
    moduleSocket.dispose();
    if (previousGame === undefined) delete globalThis.game;
    else globalThis.game = previousGame;
    if (previousConfig === undefined) delete globalThis.CONFIG;
    else globalThis.CONFIG = previousConfig;
    if (previousFoundry === undefined) delete globalThis.foundry;
    else globalThis.foundry = previousFoundry;
    if (previousHooks === undefined) delete globalThis.Hooks;
    else globalThis.Hooks = previousHooks;
    configureLogging({ debug: false });
  });

  onInit();
  assert.equal(installedModule.api, moduleApi);
  assert.ok(installedModule.api instanceof ModuleApi);
  assert.deepEqual(
    registered.map(({ namespace, key }) => ({ namespace, key })),
    [
      { namespace: MODULE_ID, key: "debug" },
      { namespace: MODULE_ID, key: "provider" },
      { namespace: MODULE_ID, key: "source-language" },
      { namespace: MODULE_ID, key: "target-language" },
      { namespace: MODULE_ID, key: "preserve-html" },
      { namespace: MODULE_ID, key: "formality" },
      { namespace: MODULE_ID, key: "in-place" },
      { namespace: MODULE_ID, key: "separate-folder" },
      { namespace: MODULE_ID, key: "translate-folder-name" },
      { namespace: MODULE_ID, key: "translate-journal-name" },
      { namespace: MODULE_ID, key: "link-redirect" },
      { namespace: MODULE_ID, key: "mymemory-email" },
      { namespace: MODULE_ID, key: "lingva-instances" },
      { namespace: MODULE_ID, key: "libretranslate-endpoint" },
      { namespace: MODULE_ID, key: "libretranslate-token" },
      { namespace: MODULE_ID, key: "deepl-token" },
      { namespace: MODULE_ID, key: "deepl-proxy-url" },
      { namespace: MODULE_ID, key: "deepl-glossary-id" },
      { namespace: MODULE_ID, key: "microsoft-token" },
      { namespace: MODULE_ID, key: "microsoft-region" },
      { namespace: MODULE_ID, key: "microsoft-proxy-url" },
      { namespace: MODULE_ID, key: "provider-chain" },
      { namespace: MODULE_ID, key: "mymemory-enabled" },
      { namespace: MODULE_ID, key: "mymemory-priority" },
      { namespace: MODULE_ID, key: "lingva-enabled" },
      { namespace: MODULE_ID, key: "lingva-priority" },
      { namespace: MODULE_ID, key: "libretranslate-enabled" },
      { namespace: MODULE_ID, key: "libretranslate-priority" },
      { namespace: MODULE_ID, key: "deepl-enabled" },
      { namespace: MODULE_ID, key: "deepl-priority" },
      { namespace: MODULE_ID, key: "microsoft-enabled" },
      { namespace: MODULE_ID, key: "microsoft-priority" },
      { namespace: MODULE_ID, key: "translation-map" },
    ],
  );
  assert.deepEqual(registeredKeybindings, [{ namespace: MODULE_ID, action: "translate-highlighted-text" }]);
  assert.equal(typeof renderHooks.get("renderSettingsConfig"), "function");
  assert.equal(typeof renderHooks.get("getHeaderControlsApplicationV2"), "function");
  assert.deepEqual(reads, []);
  assert.equal(moduleApi.ready, false);
  assert.equal(moduleApi.socket.active, false);
  assert.equal(installedModule.socket, true);
  assert.equal(typeof globalThis.CONFIG.queries[`${MODULE_ID}.getStatus`], "function");

  phase = "setup";
  onSetup();
  assert.deepEqual(reads, [{ namespace: moduleApi.id, key: "debug", phase: "setup" }]);

  phase = "ready";
  await onReady();
  assert.equal(await moduleApi.whenReady, moduleApi);
  assert.equal(installedModule.socket, moduleApi.socket);
  assert.equal(installedModule.socket.active, true);
  assert.equal(installedModule.socket.compat, moduleApi.socket.compat);
  assert.equal(installedModule.socket.compat.active, true);
  assert.equal(installedModule.toObject(true).socket, true);
  assert.deepEqual(loadedTemplates, [`${MODULE_PATH}/templates/module-settings.hbs`]);
  assert.deepEqual(emitted, [[`${MODULE_ID}.ready`, moduleApi]]);
  const status = await globalThis.CONFIG.queries[`${MODULE_ID}.getStatus`]({}, { user });
  assert.deepEqual(status, {
    id: MODULE_ID,
    title: MODULE_TITLE,
    version: "14.0.0",
    ready: true,
    status: "ready",
    socketActive: true,
    socketProvider: "foundry",
  });
  assert.deepEqual(await globalThis.CONFIG.queries[`${MODULE_ID}.compat-getStatus`]({ args: [] }, { user }), {
    result: [status],
  });
});

test("the public API waits for initialization and coalesces simultaneous opens", async () => {
  let openCount = 0;
  let completeOpen;
  let signalStarted;
  const started = new Promise((resolve) => {
    signalStarted = resolve;
  });
  const application = { id: "settings" };
  const controller = createApiController(() => {
    openCount += 1;
    signalStarted();
    return new Promise((resolve) => {
      completeOpen = resolve;
    });
  });

  const first = controller.api.open();
  const second = controller.api.openSettings();
  await Promise.resolve();
  assert.equal(openCount, 0);
  assert.equal(controller.api.ready, false);

  controller.markReady();
  controller.markReady();
  assert.equal(await controller.api.whenReady, controller.api);
  await started;
  assert.equal(openCount, 1);
  completeOpen(application);
  assert.deepEqual(await Promise.all([first, second]), [application, application]);
  assert.equal(controller.api.status, "ready");
});

test("the public API translates a document and a text after readiness", async () => {
  const calls = [];
  const api = new ModuleApi({
    openApplication: () => {},
    socket: null,
    translateDocument: async (uuid, options) => {
      calls.push({ uuid, options });
      return { uuid: "Item.copy", name: "Spada", type: "Item", inPlace: false };
    },
    translateText: async (text, options) => {
      calls.push({ text, options });
      return "Hallo";
    },
  });

  const pending = api.translate("Item.original", { inPlace: true });
  await Promise.resolve();
  assert.deepEqual(calls, []);
  api._markReady();
  assert.deepEqual(await pending, { uuid: "Item.copy", name: "Spada", type: "Item", inPlace: false });
  assert.deepEqual(calls, [{ uuid: "Item.original", options: { inPlace: true } }]);
  assert.equal(await api.translateText("Hello", { targetLanguage: "DE" }), "Hallo");
  assert.deepEqual(calls.at(-1), { text: "Hello", options: { targetLanguage: "DE" } });
});

test("a translation requested through the API waits for a failed initialization", async () => {
  const controller = createApiController(() => {});
  const expected = new Error("Template loading failed");
  const waiting = assert.rejects(controller.api.translate("JournalEntry.abc"), (error) => error === expected);
  controller.fail(expected);
  await waiting;
});

test("error reporting preserves a startup failure even if UI services are unavailable", (t) => {
  const previousGame = globalThis.game;
  const previousUi = globalThis.ui;
  const previousError = console.error;
  const previousWarn = console.warn;
  const logged = [];
  globalThis.game = {
    i18n: {
      format() {
        throw new Error("Localization is unavailable.");
      },
    },
  };
  globalThis.ui = {
    notifications: {
      error() {
        throw new Error("Notifications are unavailable.");
      },
    },
  };
  console.error = (...values) => {
    logged.push(values);
  };
  console.warn = () => {};
  t.after(() => {
    if (previousGame === undefined) delete globalThis.game;
    else globalThis.game = previousGame;
    if (previousUi === undefined) delete globalThis.ui;
    else globalThis.ui = previousUi;
    console.error = previousError;
    console.warn = previousWarn;
  });

  const original = new Error("Registration failed.");
  assert.doesNotThrow(() => reportError("Initialization", original));
  assert.equal(logged[0].at(-1), original);
});

test("an initialization failure rejects waiting callers and cannot become ready", async () => {
  let opened = false;
  const controller = createApiController(() => {
    opened = true;
  });
  const expected = new Error("Template loading failed");
  const waitingOpen = assert.rejects(controller.api.open(), (error) => error === expected);
  const waitingReady = assert.rejects(controller.api.whenReady, (error) => error === expected);

  controller.fail(expected);
  controller.markReady();
  await Promise.all([waitingOpen, waitingReady]);
  assert.equal(controller.api.status, "failed");
  assert.equal(controller.api.error, expected);
  assert.equal(opened, false);
});

test("a window-opening failure can be retried without corrupting readiness", async () => {
  let attempts = 0;
  const application = { id: "recovered" };
  const controller = createApiController(() => {
    attempts += 1;
    if (attempts === 1) throw new Error("Rendering failed");
    return application;
  });
  controller.markReady();

  await assert.rejects(controller.api.open(), /Rendering failed/);
  assert.equal(await controller.api.open(), application);
  assert.equal(attempts, 2);
  assert.equal(controller.api.ready, true);
});

test("the public API reports the installed package version", (t) => {
  const previous = globalThis.game;
  const controller = createApiController(() => {});
  globalThis.game = {
    modules: new Map([[controller.api.id, { version: "2.3.4" }]]),
  };
  t.after(() => {
    if (previous === undefined) delete globalThis.game;
    else globalThis.game = previous;
  });
  assert.equal(controller.api.version, "2.3.4");
});

test("the settings application manages the real client debug setting", async (t) => {
  const previousGame = globalThis.game;
  const previousFoundry = globalThis.foundry;
  const stored = { debug: false };
  const writes = [];
  const renders = [];
  class ApplicationV2 {
    async _prepareContext() {
      return { inherited: true };
    }
    async render(options) {
      renders.push(options);
      return this;
    }
  }
  globalThis.foundry = {
    applications: { api: { ApplicationV2, HandlebarsApplicationMixin: (Base) => class extends Base {} } },
  };
  globalThis.game = {
    user: { isGM: true },
    i18n: {
      localize: (key) => key,
      format: (key, data) => `${key} ${JSON.stringify(data)}`,
    },
    modules: new Map([[MODULE_ID, { version: "14.0.0", bugs: "https://github.com/example/renamed-module/issues" }]]),
    settings: {
      get(namespace, key) {
        assert.equal(namespace, MODULE_ID);
        return stored[key];
      },
      async set(namespace, key, value) {
        writes.push({ namespace, key, value });
        stored[key] = value;
        return value;
      },
    },
  };
  t.after(() => {
    if (previousGame === undefined) delete globalThis.game;
    else globalThis.game = previousGame;
    if (previousFoundry === undefined) delete globalThis.foundry;
    else globalThis.foundry = previousFoundry;
  });

  const { ModuleSettingsApplication } = await import("../src/scripts/applications/module-settings.ts");
  const application = new ModuleSettingsApplication();
  const context = await application._prepareContext({});
  assert.equal(context.inherited, true);
  assert.equal(context.moduleTitle, MODULE_TITLE);
  assert.equal(context.enabled, false);
  assert.equal(context.issueTrackerUrl, "https://github.com/example/renamed-module/issues");
  assert.equal(context.labels.reportIssue, translationKey("Settings.ReportIssue"));
  assert.equal(context.labels.toggle, translationKey("Application.EnableDebug"));
  assert.equal(context.provider, "mymemory");
  assert.equal(context.canSelectProvider, true);
  assert.deepEqual(
    context.providers.map((provider) => provider.id),
    ["mymemory", "lingva", "libretranslate", "deepl", "microsoft"],
  );
  assert.deepEqual(
    context.providers.map((provider) => provider.active),
    [true, false, false, false, false],
  );
  assert.equal(ModuleSettingsApplication.DEFAULT_OPTIONS.id, `${MODULE_ID}-settings`);
  assert.equal(ModuleSettingsApplication.PARTS.content.template, `${MODULE_PATH}/templates/module-settings.hbs`);

  let prevented = false;
  const button = { disabled: false };
  await ModuleSettingsApplication.toggleDebug.call(application, { preventDefault: () => (prevented = true) }, button);
  assert.equal(prevented, true);
  assert.equal(button.disabled, false);
  assert.deepEqual(writes, [{ namespace: MODULE_ID, key: "debug", value: true }]);
  assert.deepEqual(renders, [{ force: false }]);
  const refreshed = await application._prepareContext({});
  for (const bugs of [undefined, "invalid", "javascript:void(0)"]) {
    globalThis.game.modules.get(MODULE_ID).bugs = bugs;
    assert.equal((await application._prepareContext({})).issueTrackerUrl, null);
  }
  assert.equal(refreshed.enabled, true);
  assert.equal(refreshed.labels.toggle, translationKey("Application.DisableDebug"));

  assert.equal(context.activeProvider.id, "mymemory");
  assert.equal(context.activeProvider.label, translationKey("Translation.Providers.MyMemory"));
  assert.equal(context.activeProvider.status, translationKey("Application.Providers.NoKey"));
  assert.deepEqual(
    context.activeProvider.fields.map((field) => [field.key, field.type]),
    [
      ["mymemory-enabled", "checkbox"],
      ["mymemory-priority", "priority"],
      ["mymemory-email", "text"],
    ],
  );
  assert.equal(context.activeProvider.fields[0].isCheckbox, true);
  assert.equal(context.activeProvider.fields[0].kind, "boolean");
  assert.equal(context.activeProvider.fields[1].isPriority, true);
  assert.equal(context.activeProvider.fields[1].kind, "number");
  assert.deepEqual(
    context.activeProvider.fields[1].options.map((option) => option.value),
    ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"],
  );
  assert.equal(context.chain.enabled, false);
  assert.deepEqual(
    context.chain.order.map((provider) => provider.id),
    ["mymemory", "lingva", "libretranslate", "deepl", "microsoft"],
  );
  assert.equal(context.labels.chainTitle, translationKey("Application.Chain.Title"));
  assert.equal(context.labels.chainLabel, translationKey("Application.Chain.Label"));
  assert.equal(context.labels.providersSelect, translationKey("Application.Providers.Select"));
  assert.equal(context.labels.providerDocs, translationKey("Application.Providers.Docs"));
  assert.equal(context.activeProvider.docsUrl, "https://mymemory.translated.net/doc/usagelimits.php");
  assert.equal(
    context.activeProvider.docsLabel,
    `${translationKey("Application.Providers.DocsLabel")} ${JSON.stringify({ provider: translationKey("Translation.Providers.MyMemory") })}`,
  );

  await application.selectProviderById("deepl");
  const missing = await application._prepareContext({});
  assert.deepEqual(
    missing.activeProvider.fields.map((field) => field.key),
    ["deepl-enabled", "deepl-priority", "deepl-token", "deepl-proxy-url", "formality", "deepl-glossary-id"],
  );
  assert.equal(missing.activeProvider.status, translationKey("Application.Providers.TokenMissing"));

  stored["deepl-token"] = "secret";
  stored.formality = "prefer_more";
  stored["deepl-glossary-id"] = "def3a26b-3e84-45b3-84ae-0c0aaf3525f7";
  stored["deepl-enabled"] = true;
  stored["deepl-priority"] = 1;
  stored["mymemory-priority"] = 2;
  const configured = await application._prepareContext({});
  assert.equal(configured.activeProvider.id, "deepl");
  assert.equal(configured.activeProvider.status, translationKey("Application.Providers.Ready"));
  assert.deepEqual(
    configured.providers.map((provider) => provider.active),
    [false, false, false, true, false],
  );
  assert.equal(configured.activeProvider.fields[0].checked, true);
  assert.deepEqual(
    configured.activeProvider.fields[1].options.filter((option) => option.selected).map((option) => option.value),
    ["1"],
  );
  assert.equal(configured.activeProvider.fields[2].value, "secret");
  assert.equal(configured.activeProvider.fields[2].type, "password");
  assert.equal(configured.activeProvider.fields[3].value, "");
  assert.equal(configured.activeProvider.fields[4].isChoice, true);
  assert.deepEqual(
    configured.activeProvider.fields[4].options.map((option) => [option.value, option.selected]),
    [
      ["prefer_more", true],
      ["prefer_less", false],
    ],
  );
  assert.equal(configured.activeProvider.fields[5].type, "text");
  assert.equal(configured.activeProvider.fields[5].value, "def3a26b-3e84-45b3-84ae-0c0aaf3525f7");
  assert.deepEqual(
    configured.chain.order.map((provider) => provider.id),
    ["deepl", "mymemory", "lingva", "libretranslate", "microsoft"],
  );

  stored["deepl-enabled"] = false;
  const disabled = await application._prepareContext({});
  assert.equal(disabled.activeProvider.status, translationKey("Application.Providers.Disabled"));
  assert.deepEqual(
    disabled.chain.order.map((provider) => provider.id),
    ["mymemory", "lingva", "libretranslate", "microsoft"],
  );
  stored["deepl-enabled"] = true;

  await application.selectProviderById("microsoft");
  const microsoft = await application._prepareContext({});
  assert.deepEqual(
    microsoft.activeProvider.fields.map((field) => field.key),
    ["microsoft-enabled", "microsoft-priority", "microsoft-token", "microsoft-region", "microsoft-proxy-url"],
  );
  assert.equal(microsoft.activeProvider.fields[2].type, "password");
  assert.equal(microsoft.activeProvider.status, translationKey("Application.Providers.TokenMissing"));
  stored["microsoft-token"] = "key";
  assert.equal(
    (await application._prepareContext({})).activeProvider.status,
    translationKey("Application.Providers.Ready"),
  );
  delete stored["microsoft-token"];

  const docs = {};
  for (const provider of ["mymemory", "lingva", "libretranslate", "deepl", "microsoft"]) {
    await application.selectProviderById(provider);
    docs[provider] = (await application._prepareContext({})).activeProvider.docsUrl;
  }
  assert.equal(new Set(Object.values(docs)).size, 5);
  assert.ok(
    Object.values(docs).every((url) => url.startsWith("https://")),
    JSON.stringify(docs),
  );
  assert.equal(docs.deepl, "https://developers.deepl.com/docs");
  assert.equal(
    docs.microsoft,
    "https://learn.microsoft.com/en-us/azure/ai-services/translator/text-translation/reference/v3/translate",
  );

  await application.updateSetting("deepl-token", "rotated");
  assert.deepEqual(writes.at(-1), { namespace: MODULE_ID, key: "deepl-token", value: "rotated" });
  await application.updateSetting("deepl-enabled", false, "boolean");
  assert.deepEqual(writes.at(-1), { namespace: MODULE_ID, key: "deepl-enabled", value: false });
  await application.updateSetting("deepl-priority", "7", "number");
  assert.deepEqual(writes.at(-1), { namespace: MODULE_ID, key: "deepl-priority", value: 7 });
  await application.updateSetting("provider-chain", true, "boolean");
  assert.deepEqual(writes.at(-1), { namespace: MODULE_ID, key: "provider-chain", value: true });
  globalThis.game.user.isGM = false;
  const writeCount = writes.length;
  await application.updateSetting("deepl-token", "ignored");
  assert.equal(writes.length, writeCount);
});

test("the fallback preserves method context, arguments, return values, and an inherited method", (t) => {
  const prototype = {
    multiply(value) {
      return this.factor * value;
    },
  };
  const target = Object.assign(Object.create(prototype), { factor: 3 });
  globalThis.__moduleTemplateTest = target;
  t.after(() => {
    delete globalThis.__moduleTemplateTest;
  });

  LibWrapperFallback.register(
    "test",
    "__moduleTemplateTest.multiply",
    function (wrapped, value) {
      assert.equal(this, target);
      return wrapped(value + 1) + 2;
    },
    "WRAPPER",
  );

  assert.equal(target.multiply(2), 11);
  assert.equal(prototype.multiply.call({ factor: 2 }, 2), 4);
});

test("the fallback handles a quoted getter and setter without altering the other accessor", (t) => {
  const target = {
    value: 2,
    get ["sample.value"]() {
      return this.value;
    },
    set ["sample.value"](value) {
      this.value = value;
    },
  };
  globalThis.__moduleTemplateTest = target;
  t.after(() => {
    delete globalThis.__moduleTemplateTest;
  });

  LibWrapperFallback.register(
    "test",
    "__moduleTemplateTest['sample.value']",
    function (wrapped) {
      return wrapped() * 2;
    },
    "WRAPPER",
  );
  LibWrapperFallback.register(
    "test",
    '__moduleTemplateTest["sample.value"]#set',
    function (wrapped, value) {
      return wrapped(value + 1);
    },
    "WRAPPER",
  );

  target["sample.value"] = 4;
  assert.equal(target.value, 5);
  assert.equal(target["sample.value"], 10);
  assert.throws(() => LibWrapperFallback.register("test", "__moduleTemplateTest.missing", () => {}), /missing/);
});

test("real libWrapper is preferred without creating a fallback registration", (t) => {
  const previous = globalThis.libWrapper;
  const real = { is_fallback: false, register() {} };
  globalThis.libWrapper = real;
  t.after(() => {
    if (previous === undefined) delete globalThis.libWrapper;
    else globalThis.libWrapper = previous;
  });

  assert.equal(getLibWrapper(), real);
  delete globalThis.libWrapper;
  assert.equal(getLibWrapper(), LibWrapperFallback);
});

test("template helpers use the module namespace and preserve existing registrations", (t) => {
  const original = globalThis.Handlebars;
  t.after(() => {
    if (original === undefined) delete globalThis.Handlebars;
    else globalThis.Handlebars = original;
  });
  const core = (text) => text;
  const registry = { localize: core };
  globalThis.Handlebars = { helpers: registry, registerHelper: (helpers) => Object.assign(registry, helpers) };
  HandlebarsHelpers.register();
  assert.deepEqual(registry, { localize: core });

  class CustomHelpers extends HandlebarsHelpers {
    static helpers = { localize: (text) => text.toUpperCase() };
  }
  CustomHelpers.register();
  CustomHelpers.register();
  const key = `${MODULE_ID}-localize`;
  assert.equal(registry[key]("hello"), "HELLO");
  assert.equal(registry.localize, core);

  class ConflictingHelpers extends HandlebarsHelpers {
    static helpers = { fresh: core, localize: core };
  }
  assert.throws(() => ConflictingHelpers.register(), /already registered/);
  assert.equal(registry[key], CustomHelpers.helpers.localize);
  assert.equal(Object.hasOwn(registry, `${MODULE_ID}-fresh`), false);
});
