# Module API

Macros and other modules can access the API at `game.modules.get(MODULE_ID).api` after Foundry's `init` hook. In a running world, try this in the browser console.

```js
const api = game.modules.get("comprehend-languages").api;
await api.whenReady;
console.log(api.getStatus());
await api.openSettings();
```

## Editor support

From a checkout, run `npm ci` and `npm run types`. A TypeScript integration at the checkout root can import the generated public interface as a type.

```ts
import type { ModuleApi } from "./.generated/types/scripts/api.js";

export async function inspectModule(api: ModuleApi) {
    return (await api.whenReady).getStatus();
}
```

## Readiness and status

- `id`, `title`, and `version` identify the running module.
- `status` starts as `"initializing"` and becomes `"ready"` or `"failed"`. The boolean `ready` is true once initialization succeeds.
- `whenReady` resolves to the API instance on success. If initialization fails, it rejects with the same `Error` exposed by `error`. Before a failure, `error` is `null`.
- `getStatus()` returns a snapshot with `id`, `title`, `version`, `ready`, `status`, `socketActive`, and `socketProvider`. The provider is `"foundry"` while the service is active and `null` otherwise.
- `openSettings()` and its alias `open()` wait for readiness and return a promise for the rendered settings application.

An integration that starts before the module can register a listener for the module-specific ready hook. Foundry passes the initialized API to the callback.

```js
Hooks.once("comprehend-languages.ready", (api) => {
    console.log(api.getStatus());
});
```

## Translating without a sheet

`translate()` and `translateText()` run the same pipeline as the sheet control and the `Alt+T` keybinding, but they never open a dialog: the caller receives the result, or the failure, as a promise.

```js
const api = game.modules.get("comprehend-languages").api;
await api.whenReady;

// Translate the description of an item into a new item, and read its UUID.
const outcome = await api.translate("Item.abc123");
console.log(outcome); // { uuid: "Item.def456", name: "Sword_DE", type: "Item", inPlace: false }

// Replace the content of a journal entry in place.
await api.translate("JournalEntry.ghi789", { inPlace: true });

// Translate the entry that owns a journal page.
await api.translate("JournalEntry.ghi789.JournalEntryPage.page01", { inPlace: true });

// Translate a text or HTML fragment, without touching a document.
const text = await api.translateText("<p>Hello world</p>", { targetLanguage: "IT" });
```

`translate(uuid, options?)` returns a promise for a `TranslationOutcome`, or for `null` when the document has nothing to translate (a journal entry without text, an item without a description, an actor without a biography). A journal page UUID translates the entry that owns the page, because the module translates whole entries.

| Field     | Meaning                                                                                |
| --------- | -------------------------------------------------------------------------------------- |
| `uuid`    | UUID of the translated document: the created copy, or the original for an in-place run |
| `name`    | Name of the translated document                                                        |
| `type`    | `"JournalEntry"`, `"Item"`, or `"Actor"`                                               |
| `inPlace` | Whether the original document was replaced instead of copied                           |

`translateText(text, options?)` returns a promise for the translated fragment, and the input itself when it carries no text.

| Option           | Meaning                                                                                      |
| ---------------- | -------------------------------------------------------------------------------------------- |
| `inPlace`        | Replace the original instead of creating a copy. Defaults to the stored **In place** setting |
| `targetLanguage` | Target language code of the run, such as `DE` or `PT`. Defaults to the stored setting        |

Both methods wait for `whenReady` before they read a setting. The run uses the stored preferences of the world, including the provider, the chain, the source language, the DeepL formality and glossary, and the folder and name options; the two options above override one call only, and they are not saved.

`translate()` requires a Gamemaster, because it creates or updates world documents. `translateText()` is available to every user, like the keybinding.

### Failures

The API rejects with an `Error` instead of showing a dialog. The typed failures are exported by the module source, and their `name` identifies them for a caller that only inspects the error.

| Error                      | Cause                                                                     |
| -------------------------- | ------------------------------------------------------------------------- |
| `NotAuthorizedError`       | `translate()` was called by a user who is not a Gamemaster                |
| `UnsupportedDocumentError` | The UUID names no journal entry, journal page, item, or actor             |
| `InvalidTokenError`        | The selected provider needs a key that the world did not store            |
| `NoProviderEnabledError`   | No enabled provider can receive a request                                 |
| `QuotaExceededError`       | The provider answered that the monthly quota is exhausted                 |
| `DailyLimitError`          | The provider answered that the daily quota is exhausted                   |
| `TooManyRequestsError`     | The provider asked the caller to slow down, after the retries             |
| `ProviderUnavailableError` | The request was blocked or the service did not answer                     |
| `GlossaryError`            | The DeepL glossary has no dictionary for the language pair of the run     |
| `TranslationError`         | Another failure of the provider, or an unsupported `targetLanguage` value |

```js
try {
    await api.translate(uuid, { targetLanguage: "IT" });
} catch (error) {
    if (error.name === "NoProviderEnabledError") ui.notifications.warn("Enable a translation provider first.");
    else throw error;
}
```

### Batch translation

A macro can walk a folder and translate every document it contains. The outcome tells the copy that was created, so the caller can record it or report the count.

```js
const api = game.modules.get("comprehend-languages").api;
await api.whenReady;

const folder = game.folders.get("folderId");
const translated = [];
for (const entry of folder.contents) {
    const outcome = await api.translate(entry.uuid);
    if (outcome) translated.push(outcome.uuid);
}
ui.notifications.info(`${translated.length} document(s) translated.`);
```

The module already spaces its requests to stay inside the provider limits, so a batch of many documents takes as long as the provider needs. A journal entry with several pages waits five seconds between two pages, as the sheet control does.

## Remote calls

After `await api.whenReady`, use `api.socket` for named calls to other clients. The active service is also available at `game.modules.get(MODULE_ID).socket`. The built-in `getStatus` action returns the receiving client's status snapshot.

```js
const gmStatus = await api.socket.executeAsGM("getStatus", {}, { timeout: 5000 });
console.log(gmStatus);
```

- `executeAsGM(action, payload?, options?)` and `executeAsUser(action, userId, payload?, options?)` return a promise for one recipient's result. The GM call requires an active GM.
- `executeForUsers(action, userIds, payload?, options?)`, `executeForEveryone(action, payload?, options?)`, and `executeForOthers(action, payload?, options?)` return a promise for a map keyed by Foundry user, with a fulfilled or rejected result for each recipient.
- The payload defaults to `{}` and accepts a JSON object or array. Set `options.timeout` in milliseconds to limit how long the caller waits. Remote calls require Foundry's `QUERY_USER` permission and the action's authorization.

See the [runtime guide](../runtime.md) for action registration and authorization, and the [socketlib migration guide](../socketlib-migration.md) for the optional `api.socket.compat` interface.

## Documenting this module

Keep this page as the public API reference for the module. When a method or remote action is exposed, document its name, arguments, result, readiness and permission requirements, and a working example.
