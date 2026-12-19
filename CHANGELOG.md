# Changelog

Notable changes to this module are recorded here, following [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [14.0.2] - 2026-12-19

### Fixed

- Package only runtime files from `src/` and compiled packs. Keep the wiki, tests and repository documents out of the module ZIP.

## [14.0.1] - 2026-12-11

### Changed

- A translated copy is named `<original name>_<LANG>` instead of `<LANG>_<original name>`, and the separate folder follows the same rule, so the copies of one language sort by the original name next to the document they translate instead of grouping under the language code.

### Fixed

- The links of a translated copy open the copies of the language of that copy: `pippo_en` keeps pointing at the English journals even when the target language of the world is another one, while a document that is not a copy keeps using the target language.

## [14.0.0] - 2026-12-11

### Added

- A translate control in the header of journal entry and item sheets, available to the GM.
- `Alt+T` translates the current text selection into a read-only dialog. The keybinding is configurable in Foundry's controls.
- Typed DeepL failures for an exceeded monthly quota, an invalid token, and rate limiting, each with its own message.
- The module API at `game.modules.get("comprehend-languages").api`, with readiness, status, and settings-window access.
- `api.translate(uuid, options?)` translates a journal entry, a journal page, an item, or an actor by UUID without opening its sheet, and returns the UUID and the name of the translated document, or `null` when the document has nothing to translate. A journal page UUID translates the entry that owns the page.
- `api.translateText(text, options?)` translates a text or HTML fragment for a macro, without touching a document and without the Gamemaster requirement of the document translation.
- `inPlace` and `targetLanguage` overrides on both API methods, applied to one call without changing the stored settings.
- Typed failures for the API, so a caller handles a rejected promise instead of a dialog: `NotAuthorizedError` for a caller that is not a Gamemaster, `UnsupportedDocumentError` for a UUID the module does not translate, and the existing provider failures for a missing key, a disabled provider, a quota, a rate limit, and an unreachable service.
- Versioned guides under `wiki/` for configuration, development, runtime behavior, verification, and releasing.
- Four translation providers, each with its own settings: MyMemory without an account (the new default), Lingva with a list of public instances and automatic fallback, a LibreTranslate endpoint of your own, and DeepL with its API token.
- A provider selector in the module settings window: the pressed engine is the active one, and the panel below shows only the settings of that engine, with the hint of each field.
- A documentation link in each provider panel, which opens the official page of that engine: the MyMemory usage limits, the Lingva instances and API, the LibreTranslate API reference, or the DeepL API documentation.
- A **Configure providers** button at the top of the module category in Foundry's settings page, which opens the module window.
- `foundry-sanitizer.ts` protects `@UUID[...]`, `@Compendium[...]`, the legacy `@Actor[...]`-style links, and `[[...]]` inline rolls behind neutral placeholders, and restores them with a pattern that tolerates the spaces a translator adds.
- `chunker.ts` splits a long text at sentence and word boundaries for the providers that limit the length of a request, without splitting a protected expression.
- A journal entry without any text now reports that there is nothing to translate instead of creating an empty copy.
- Actor biographies are translated from the sheet header, with the same in-place or copy behaviour as journals and items: the module reads the biography field of the game system, so an NPC imported by another module is translated without configuration.
- A **DeepL Glossary ID** setting: the module sends the selected glossary with every DeepL request, so the terminology of a DeepL glossary is applied to journals, items, actors, and document names. A glossary without a dictionary for the language pair of the translation is reported with its own message instead of a generic failure.
- A **Translation chain** checkbox in the module settings window: with the chain on, every enabled provider is tried in the order of its priority, so an engine without a key, with an exhausted quota, or unreachable hands the document to the next one. The window lists the resulting order under the checkbox.
- An **Enabled** checkbox and a **Priority** dropdown from `1` to `10` in the panel of every provider, so a world can keep an engine configured but out of the translation.
- A warning when every provider is disabled: the translate controls do nothing and the module asks for at least one enabled provider instead of sending a request nobody can answer.
- `ChainProvider` and the `isReady()` and `shouldFallback(error)` methods of the `TranslationProvider` contract, which report whether an engine can receive a request and whether its failure belongs to the engine or to the configuration of the run.
- Laboratory scenarios in the private Foundry laboratory, under `scenarios/modules/comprehend-languages/`, that verify the translation feature in a real Foundry 14 world.
- A **Link Redirect** setting, on by default: a link to a journal entry, a journal page, an item, or an actor opens the translated copy in the language of the document you are reading, or in the target language, when the world has one. The module points the rendered link to the copy, so the stored content keeps its original links and removing the module leaves every link on the original.
- `translation-map.ts` records the copy of every document translated from this version on, with the page pairs of a journal entry, and forgets a copy that is deleted.
- `link-redirect.ts` redirects the `data-uuid` of the document links of every rendered application and chat message, and leaves a link on the original for a language without a copy.
- A fifth translation provider, Microsoft Translator, configured with the subscription key of an Azure Translator resource and the region of that resource: the module posts the protected markup with `textType=html`, converts the stored language codes to the codes of the service (`ZH` becomes `zh-Hans`), and reports a rejected key, an exhausted quota, and a rate-limited request with their own messages.
- A **Microsoft Translator Endpoint** setting, which routes the requests through a proxy of your own when the browser cannot call the Azure service directly; an empty value calls the service.
- A Microsoft Translator tab in the module settings window, with the key, the region, the endpoint, the enabled checkbox, the chain priority, and the status of the engine.
- Translations of the module interface in German, Spanish, French, Italian, Japanese, and Brazilian Portuguese, each keeping the keys of the English source file and declared in the manifest, so Foundry offers them in its language dropdown.

### Changed

- Rebuilt the module on the TypeScript and Vite toolchain: strict types against the Foundry v14 declarations, `node --test` suites, ESLint, Prettier, and reproducible release packaging.
- Dialogs use `foundry.applications.api.DialogV2` instead of the removed `ui.windows` workflow.
- The manifest requires Foundry v14, the generation the module is verified on, so the module is no longer installed on v12 or v13.
- Translation requests keep the HTML formatting of the source text and convert legacy `@Actor[...]` links to the `@UUID[...]` syntax.
- The module settings window configures one provider at a time: the pressed engine is the active one, the panel below shows only its settings, and a field is saved when the operator leaves it.
- The provider buttons of the module settings window are tabs: the selected tab is marked with `aria-selected`, and the panel below it is the `tabpanel` of that tab.
- The **Priority** dropdown of a provider states in its label that the value is used only when the translation chain is enabled, so the panel does not suggest a second selection rule while the chain is off.
- The translation actions share one token check and one failure policy, so a missing token and a provider failure are reported the same way from the sheet control, the item control, and the keybinding. Only DeepL and Microsoft Translator require a token now.
- MyMemory and Lingva receive the text nodes of the content, so the tags, the Foundry classes, and the `data-*` attributes are never sent. The text inside `script`, `style`, `code`, `pre`, `.inline-roll`, and `[data-formula]` is skipped, and the spaces around an inline tag are kept.
- LibreTranslate and DeepL receive the protected markup in their native HTML mode; a paragraph longer than the request limit is translated through its text nodes instead of being cut.
- Document and folder names are translated with the provider selected in the world, not with DeepL only.
- The DeepL proxy is configurable through **DeepL Proxy URL**; an empty value keeps the proxy of this module.
- The README states how each provider resolves CORS: DeepL through its proxy, Lingva and LibreTranslate through the instance list or the endpoint, and MyMemory with its fixed endpoint.
- Legacy `@Actor[...]` links are preserved verbatim instead of being rewritten to `@UUID[...]`, because the placeholders already protect them.
- Fragments without text are kept as they are and are not sent to a provider.
- The screenshots moved from `img/` to `wiki/img/`, so they are published with the documentation that links them.

### Removed

- The webpack, Babel, Jest, and Cypress toolchain, together with the vendored Foundry declarations and the semantic-release configuration.
- The **Icon Only** setting. ApplicationV2 header controls are icon buttons with a tooltip, so the option no longer has an effect.
- The `ui.windows` interceptor that added the translate button to legacy `FormApplication` sheets.

### Fixed

- Existing worlds keep their DeepL token and preferences: the stored setting keys (`deepl-token`, `target-language`, `formality`, `in-place`, `separate-folder`, `translate-folder-name`, `translate-journal-name`) are unchanged.
- A request the browser blocks (CORS, offline machine, unreachable proxy, LibreTranslate server that is not running) is reported as an unreachable provider with the hint to check the endpoint or the instances, instead of a generic failure that only said `Failed to fetch` in the console.
- The **Translate Journal Name** setting translates the names of journal pages again, as in the previous releases.
- A page or a description that contains only HTML tags is no longer sent to a provider as if it had text.
- A world that translates with Microsoft Translator and stores only the Microsoft key is no longer blocked by the missing DeepL token: the shared token check reads the key of the selected provider, and the settings window reads the same key for the status of a provider panel.

## 13.0.0 (2026-02-18)

- Done: https://github.com/p4535992/foundryvtt-comprehend-languages/issues/2
- Add PR: https://github.com/p4535992/foundryvtt-comprehend-languages/pull/8

## [2.3.0] (2025-05-29)

Adding own Reverse Proxy to the DeepL API to prevent the "Fetch to fail" Error message.
Since the proxy address is not configurable at the moment do not use this release if you don't trust me using my proxy to circumvent DEEPLs CORS Policy.
Your request will include your API key and your content which will pass through the proxy

## [2.2.3](https://github.com/Meneltamar/fvtt-comprehend-languages/compare/v2.2.2...v2.2.3) (2023-06-29)

### Bug Fixes

- Versioning and download fix. ([7da6681](https://github.com/Meneltamar/fvtt-comprehend-languages/commit/7da6681c5a2c06bf738820eba37c797c4a3841c8))

## [2.2.2](https://github.com/Meneltamar/fvtt-comprehend-languages/compare/v2.2.1...v2.2.2) (2023-06-29)

### Bug Fixes

- Final Fix for release workflow hopefully ([d07dbed](https://github.com/Meneltamar/fvtt-comprehend-languages/commit/d07dbedde10a1e538134f4793a2cf85ef3057823))

## [2.2.1](https://github.com/Meneltamar/fvtt-comprehend-languages/compare/v2.2.0...v2.2.1) (2023-06-29)

### Bug Fixes

- Clarified description of InPlace Setting and reordered settings ([a852231](https://github.com/Meneltamar/fvtt-comprehend-languages/commit/a8522310c0d0379a26523ee605cc5ddefb0491b5))
- # Release workflow ([1de9634](https://github.com/Meneltamar/fvtt-comprehend-languages/commit/1de9634ca6af605305a7b57ac1735e1a69781e7a))

### 2.3.0-BETA (2024-05-12)

- Complete rewrite of the project, structure standard, ecc.
- Add vite to build release on demand on github
- Replace typescript with javascript for better clarity and intercompatibility with other module
- Add multisystem integration for translate item description

### [2.2.3](https://github.com/Meneltamar/fvtt-comprehend-languages/compare/v2.2.2...v2.2.3) (2023-06-29)

- Bug fix: Versioning and download fix. ([7da6681](https://github.com/Meneltamar/fvtt-comprehend-languages/commit/7da6681c5a2c06bf738820eba37c797c4a3841c8))

### [2.2.2](https://github.com/Meneltamar/fvtt-comprehend-languages/compare/v2.2.1...v2.2.2) (2023-06-29)

- Bug fix: Final Fix for release workflow hopefully ([d07dbed](https://github.com/Meneltamar/fvtt-comprehend-languages/commit/d07dbedde10a1e538134f4793a2cf85ef3057823))

### [2.2.1](https://github.com/Meneltamar/fvtt-comprehend-languages/compare/v2.2.0...v2.2.1) (2023-06-29)

- Bug fix: Clarified description of InPlace Setting and reordered settings ([a852231](https://github.com/Meneltamar/fvtt-comprehend-languages/commit/a8522310c0d0379a26523ee605cc5ddefb0491b5))
- Bug fix: Release workflow ([1de9634](https://github.com/Meneltamar/fvtt-comprehend-languages/commit/1de9634ca6af605305a7b57ac1735e1a69781e7a))
