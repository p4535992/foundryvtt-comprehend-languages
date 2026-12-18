# Verification

## Version 14.0.1

Version 14.0.1 changes the name of a translated copy and the language of the links inside it. It adds no runtime dependency and changes no setting key, so the validation of 14.0.0 still applies.

### Copy naming and link language

The language code of a translated copy moved from the front to the end of the name (`<name>_DE` instead of `DE_<name>`), for the copies and for the separate folder, so the copies of one language sort by the original name. The link redirect also resolves the links of a rendered copy in the language of that copy, instead of always using the target language of the world.

Both changes came after the laboratory run of 14.0.0, which recorded the copies as `DE_<name>` and verified the redirect from an original document only. They are covered by the Node suites: the name of the copy and of the separate folder, the language read from the record of the copies, the redirect of a link inside a copy, and the link that stays on the original when the language of the copy has no translation. A laboratory run must still confirm in a real world that a copy is created as `<name>_DE`, that its folder is `<folder>_DE`, and that a link inside `pippo_en` opens the English copy.

## Version 14.0.0

Version 14.0.0 moves the module to the TypeScript and Vite toolchain and ports the DeepL translation feature to the Foundry v14 APIs. It adds the ModuleApi readiness and settings contract, explicit identity constants, native Foundry 14 queries, the opt-in SocketlibProxy, and the translate control, keybinding, and dialogs of the translation feature. Development dependencies are pinned in package.json and resolved in the committed package-lock.json; use npm ci for reproducible installations.

The validation gates for this release include:

- Strict TypeScript checking, ESLint for TypeScript and JavaScript and a source-contract check for JSON, the three identity files, literal constants, version equality, and translation roots matching the manifest ID.
- Prettier formatting checks using the repository's configuration.
- Behavioral tests with the built-in Node test runner for API readiness, native query registration, caller authorization, per-user results, guarded socket alias serialization, and targeted identity changes.
- Translation tests for the HTML splitting, the legacy link conversion, the request parameters, the typed DeepL failures for quota, token, and rate limiting, the paragraph-by-paragraph translation, the fragments without text, the retry of a rate-limited request, and the translation entry points of the API.
- Compatibility-proxy tests for instance-method signatures, handler registration and ownership, variadic arguments, return values, recipient selection, and background broadcast errors.
- Release tests for tag creation, stable and prerelease policies, interrupted uploads, draft recovery, and publication guards.
- A production Vite build and distribution validation, including structural language namespaces, injected Sass identity, and reusable settings resources.
- An isolated release build, exact-tag manifest validation, ZIP layout and checksum checks, and byte-for-byte comparison of both manifest copies.

Publication uses the explicit version entered in the Create Release workflow and requires its exact dated changelog entry. Source manifest, package, and literal MODULE_VERSION remain synchronized for development builds; release packaging stamps the selected version only into generated artifacts. Tags use strict, unprefixed SemVer. The stable channel rejects prerelease suffixes; the prerelease channel requires one.

Run `npm run check` before preparing a release. It builds the module, compiles declared source packs in a temporary directory, and verifies the combined distribution. The check leaves development compendiums in place. The GitHub Check workflow uses the same command. The Create Release workflow repeats these checks for both channels and verifies the uploaded module.json and module.zip before publishing the release.

The `SocketlibProxy` tests exercise cached access and shared readiness, registration ownership, handler names and function-reference lookup, strict caller authorization, frozen sender context, variadic JSON arguments, and preservation of `undefined` results. They also cover current-GM selection, recipient filtering without input mutation, broadcasts that do not await handlers, background error reporting, and lifecycle cleanup.

These controlled tests validate the adapter contract without emulating all socketlib behavior or establishing real Foundry delivery. The native payload/options API and per-user result map remain separate from compatibility broadcasts. Use the [migration guide](socketlib-migration.md) when choosing the interface and interpreting its promises.

## Build tools on Foundry 14.371

On 2026-12-02, the build tools were checked with the official Foundry 14.371 Node distribution and Node 24.22.3. On a clean checkout with a declared Scene pack, `npm run check` passed before any development pack existed. The Foundry CLI compiled and extracted a Scene with an embedded Level, preserving both document IDs. The `BaseModule` schema from 14.371 validated the release manifest. The LevelDB driver bundled with that build opened the database from the release ZIP and read both records.

The launcher selected the configured Node entry point and user data directory. Foundry reported generation 14, build 371 and requested a license signature. The test environment blocked the local listening socket, so the session ended before a world or browser client could connect.

## Foundry runtime validation

On 2026-12-02, the production build loaded in a licensed Foundry 14.371 world running D&D5e 6.1.2 with separate GM and player browser sessions. Both clients reached API readiness. The loaded manifest reported `minimum`, `verified` and `maximum` as `"14"`.

The player opened and closed the settings window, received the correct module status from the GM through the native socket and the positional adapter, and received successful results from both connected users in a native broadcast. The service rejected a GM-only action from the player and a query to an unknown user ID. The runtime socket alias matched the API service and both manifest serializers preserved the true socket flag. No uncaught browser errors were observed during these checks.

Repeat the [runtime smoke tests](runtime.md) and [adapter checks](socketlib-migration.md#runtime-validation) after changing the module. The runtime result above covers the named scenarios on build 14.371.

The translation feature calls the provider selected in the world settings. On 2026-12-10 it was exercised in the local Foundry 14.371 laboratory with the journal, item, and control paths, a stubbed endpoint for every provider, and a live DeepL account; see the laboratory section below. The quotas, the rate limits, and the CORS behaviour of MyMemory, Lingva, LibreTranslate, and Microsoft Translator remain unverified, so repeat the smoke test with the provider you actually use before relying on the verified compatibility.

## Local laboratory run on Foundry 14.371

On 2026-12-10 the production build was installed from `dist/comprehend-languages` into the private laboratory `foundryvtt-module-server-private` and loaded in the D&D 5e world `lab-dnd5e` (Foundry 14.371, dnd5e 6.1.2) with a Gamemaster session. The scenarios belong to the laboratory, in `scenarios/modules/comprehend-languages/`, and run from its root:

```sh
npm run smoke -- dnd5e --module comprehend-languages --scenario modules/comprehend-languages/dnd5e/comprehend_languages --enable
npm run smoke -- dnd5e --module comprehend-languages --scenario modules/comprehend-languages/common/comprehend_languages_providers --enable
```

Both runs passed with no browser exception.

On 2026-12-11 both scenarios were re-run from the laboratory directory after the move, with the build of that day: `comprehend_languages_providers` passed in 60 s and `comprehend_languages` in 70 s, both without page errors. The providers run also asserted the provider tabs of the settings window and the four-entry order of the translation chain.

`comprehend_languages` verified:

- the API readiness and the installed version;
- the world settings with their scope, type, default value, and localized label and hint;
- the `Alt+T` keybinding and the localized `Translate` label;
- the translate control on journal entry, item, and actor sheets, which Foundry 14.371 renders in the sheet's toggle-controls menu;
- the DeepL token dialog opened by the control when the DeepL provider has no token;
- the "nothing to translate" notice for a page that contains only `<p></p>`, for an item without a description, and for an actor without a biography, without creating a copy;
- the translation pipeline with the DeepL endpoint stubbed in the page: an in-place update, a copy with translated journal and page names, an actor biography translated in place with its `<p>` markup kept, a translated copy of the actor with a translated name, and seven requests, four of them with `tag_handling=html` for the content and three plain-text requests for the names, all with `target_lang`, `source_lang`, `formality`, and the `DeepL-Auth-Key` header.

`comprehend_languages_providers` stubbed every provider endpoint and verified, on a page that mixes `<strong>`, `.secret`, a `content-link` with `data-uuid`, `@UUID[Actor.abc123]{Goblin}`, and `[[/r 2d6+3 # danni]]`:

- MyMemory and Lingva received seven plain-text requests with no tag and no attribute, and the result kept the markup, the classes, the `data-uuid`, the document link, and the inline roll, with the spaces around the inline tag intact;
- LibreTranslate and DeepL received two requests with the protected markup and `format: html` and `tag_handling=html` respectively, and the same expressions came back unchanged;
- `@UUID` and `[[` never left the browser: the providers received the `__FVTT_0__` and `__FVTT_1__` placeholders;
- a paragraph longer than the MyMemory limit was split into three requests of 415 characters, below the 450-character limit;
- the module settings window showed one provider at a time: the pressed button selected the engine, and the panel below listed only the settings of that engine (`mymemory-email`; `lingva-instances`; `libretranslate-endpoint` and `libretranslate-token`; `deepl-token`, `deepl-proxy-url`, and `formality`), each with its label, and the DeepL token as a masked field;
- the documentation link of each panel pointed to the official page of that provider, opened in a new tab with `rel="noopener noreferrer"`, and named the provider in its accessible label.

The runs left the world unchanged: the temporary journals were deleted and every setting was restored. The provider endpoints were simulated, so the real quotas, the rate limits, and the CORS behaviour of MyMemory, Lingva, LibreTranslate, and Microsoft Translator remain unverified, and the GM-only visibility of the control was not checked with a player session.

### Provider tabs and translation chain

On 2026-12-11 the new settings window was checked by hand in the same laboratory world (Foundry 14.371, `lab-dnd5e`, module 14.0.0 copied from `dist`, GM user `Gamemaster`, Chromium from the lab). The world registered 26 settings: the 25 translation settings of the module, of which 18 are visible in Foundry's settings page, and the client `debug` setting; the eight `enabled` and `priority` keys stay hidden from that page, and `provider-chain` is visible. The link redirect of the next section adds two more: the visible `link-redirect` and the hidden `translation-map`.

The window rendered the four providers as tabs with `role="tab"` and `aria-selected`, and pressing the DeepL tab wrote `provider` = `deepl`. The MyMemory panel showed `Enabled` checked and `Priority` = `1`, whose label reads `Priority (Used only for the translation chain when enabled.)` with the note in italic; the DeepL panel showed `Priority` = `4`, the formality buttons, the glossary field, and the status `Token missing`. Checking `provider-chain` wrote `true` and the order list showed MyMemory 1, Lingva 2, LibreTranslate 3, DeepL 4. Clearing the four `enabled` checkboxes wrote `false` to each key, set every tab status to `Disabled`, and replaced the order with the warning "No provider is enabled, so the translate buttons do nothing. Enable at least one provider in its tab." The run restored the defaults (all providers enabled, chain off, `provider` = `mymemory`) before the server was stopped.

That check found a real defect: `providerStatus()` asked for `Application.Providers.Disabled`, which was missing from `lang/en.json`, so the status line printed the raw key. The key is now in the language file and the status reads `Disabled`.

The screenshots of the README (`wiki/img/settings-providers.png`, `settings-providers-deepl.png`, `settings-chain.png`, `settings-chain-empty.png`) come from this run. They are rendered at 520 px from the real window; the browser of the lab runs at a device scale factor of 0.8, so the captured pixels were resampled by 1.25 to the width of the earlier screenshots. The four images were captured again on 2026-12-11, after the note of the priority label was added, so they show the current label. They predate the Microsoft Translator tab, so the tabs and the chain order in the images still list the four earlier providers, and they predate the translations, so the window is in English.

What this check does not cover: no translation request was sent, so the fallback across providers, the `NoProvider` dialog, and the exhausted-provider memo of a real run remain verified by the unit tests only; the GM-only visibility was not checked with a player session; and this manual check did not run the two laboratory scenarios, which the re-run described above covers.

### Microsoft Translator provider

The Microsoft Translator engine is covered by the automated checks only. `tests/providers.test.js` asserts the request URL, the `api-version`, `to`, `from`, and `textType` parameters, the `Ocp-Apim-Subscription-Key` and `Ocp-Apim-Subscription-Region` headers, the JSON body, the conversion of the stored language codes (`ZH` becomes `zh-Hans`), the omission of the region and of the source language, and the mapping of `401`, `403`, `403001`, `400`, a response without a translation, and `429`. `tests/runtime.test.js` asserts the three settings of the provider, the fields and the status of its tab, and its documentation link.

No live request was sent: the module has no Azure key, so the free `F0` quota, the quality of a real translation, and the CORS behaviour of `https://api.cognitive.microsofttranslator.com/translate` remain unverified. The Microsoft documentation does not state whether the endpoint sends an `Access-Control-Allow-Origin` header to a browser, which is why **Microsoft Translator Endpoint** exists: check the request in the console of a real world with a key of your subscription, and set the endpoint to a proxy of your own when the browser blocks it. The world now registers 31 translation settings, of which 21 are visible in Foundry's settings page and 10 are the hidden `enabled` and `priority` keys of the five providers, plus the client `debug` setting and the hidden `translation-map`.

### Link redirect

On 2026-12-11 the link redirect was verified in the same laboratory world (Foundry 14.371, `lab-dnd5e`, module built from `dist`, GM user `Gamemaster`). The MyMemory endpoint was stubbed in the page, so the run did not depend on the network; the translation pipeline itself is covered by the sections above.

The run created a journal entry with one page, translated it from the sheet header, and read the record of the translations and the rendered links of a second journal entry:

- the world registered the new `link-redirect` setting with the value `true` and the empty `translation-map` setting;
- after the translation the map held `JournalEntry.<original>` → `DE` → `{ uuid: JournalEntry.<copy>, pages: { <original page id>: <copy page id> } }`;
- the stored content of the linking page kept `@UUID[JournalEntry.<original>]` and `@UUID[JournalEntry.<original>.JournalEntryPage.<page>]`, while the rendered links carried the UUID of the copy and of its page;
- a click on the rendered link opened `DE_<name>`, the translated copy;
- the same held for an item and for an actor: the map recorded `Item.<original>` and `Actor.<original>`, and the links of a page pointing to them opened the copies;
- a chat message with a link to the translated item rendered the UUID of the copy;
- with `link-redirect` = `false` the links stayed on the originals, and setting it back to `true` redirected them again;
- with `target-language` = `IT`, a language without a copy, the links stayed on the originals;
- deleting the copy emptied the map through the `deleteJournalEntry` hook, and the links of the next render pointed to the original again.

The run left the world unchanged: the test journals, items, actors, and the chat message were deleted, the map was reset to `{}`, and the settings were restored (`provider` = `mymemory`, `target-language` = `DE`, `link-redirect` = `true`, chain off, four providers enabled). The browser console reported no error and two warnings, both from the deprecated `renderChatMessage` hook of the dnd5e system.

What this check does not cover: the label of a redirected link keeps the text of the original document and dragging it copies the original UUID, because the module rewrites the `data-uuid` of the rendered link only; the redirect was not checked with a player session; and the copies created by an older release are not in the map, so their links stay on the original until the document is translated again.

### Actor biography run

On 2026-12-10 the actor path was verified in the same world. The extended `comprehend_languages` run passed with the translate control on an NPC sheet, the "nothing to translate" notice for an actor without a biography, and an in-place biography translation that kept its `<p>` markup; the stubbed endpoint received five requests, three of them with `tag_handling=html`.

A separate run opened the Goblin of the D&D 5e SRD bestiary, imported into the world from the bestiary compendium, and pressed the control with the DeepL endpoint stubbed: the 4,583-character biography kept its `<div class="ve-rd__b">` markup and its text was rewritten. The run restored the original biography and the world settings afterwards, and a read-back confirmed the original text and length. The provider was simulated, so the quality of a real translation of an imported biography is not covered.

### Live DeepL run

On 2026-12-10 a separate run used a real DeepL API free key. The scenario read it from the `DEEPL_KEY` environment variable, so the key never lived in a file:

- the module sent two requests through the default proxy with `tag_handling=html`, `source_lang=EN`, `target_lang=IT`, and `formality=prefer_more`, and both answered `200`;
- the page came back as `<p>Attacchi il <strong>goblin</strong> con @UUID[Actor.abc123]{Goblin} e tiri il dado [[/r 2d6+3 # danni]].</p><p><span class="secret">Nota</span> e <a class="content-link" data-uuid="Actor.def">link</a> <span class="secret">nascosti</span>.</p>`;
- the translated copy of a journal was named `Nome in tempo reale di Comprehend Languages` with the page content `Riposatevi qui.`, and its three requests carried no `tag_handling` for the two names and `tag_handling=html` for the content;
- the account counted 228 characters after the run, against a limit of 500,000.

DeepL re-tags inline markup: in the second paragraph the closing `</span>` moved and the last word came back inside a new `span.secret`. The hidden words stayed hidden, but the markup is not byte-identical to the source, so a class boundary can shift when DeepL rewrites the sentence. MyMemory, Lingva, and LibreTranslate keep the markup exactly, because they translate the text nodes only.

### Module API translation

`api.translate()` and `api.translateText()`, and the per-provider token check they share with the sheet control, were added after the laboratory run of this release. They are covered by the Node suites only: the resolution of a document UUID and of a journal page UUID, the Gamemaster requirement, a UUID the module does not translate, an unsupported target language, the missing key of the selected provider, a world without an enabled provider, the in-place update, the created copy with its record in the translation map, a document without text, and a text fragment. The suites run with **Preserve HTML** off, because translating an HTML fragment needs the browser document; the HTML path and the Microsoft key fix therefore still need a laboratory run before the API is used in a world.

## Maintaining the verification record

Keep release-specific test results separate from compatibility claims. Adding a dependency, integration, compendium, or permission-sensitive feature may require additional focused checks. Record the exact Foundry build and client roles used when completing runtime validation.
