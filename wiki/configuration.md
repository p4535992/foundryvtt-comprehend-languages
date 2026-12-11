# Project configuration

This module preserves the useful conventions from Pin Cushion while adapting
them to TypeScript, Vite, and ESLint 10. The official D&D 5e repository supplies a
second reference for modern Foundry development. Its project-specific formatting
rules and additional lint plugins are not dependencies of this module.

## Module identity

Only three authored files need manual identity changes:

| File                       | Required identity values                                                                                        |
| -------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `src/module.json`          | `id`, `title`, and `version`, plus module authors and project URLs                                              |
| `package.json`             | `name` matching the module id and `version` matching the manifest, plus package authors and repository metadata |
| `src/scripts/constants.ts` | Explicit exported string literals `MODULE_ID`, `MODULE_TITLE`, and `MODULE_VERSION` matching the manifest       |

Keep versions as strict unprefixed SemVer, such as `14.0.0` or `14.0.1-rc.1`. Runtime code imports the constants; build and source checks validate their equality with the JSON metadata. Derived paths, query names, and localization keys must not introduce another hard-coded module identity.

`npm run rename-module` updates those three files and the generated lockfile root metadata. It supports `--id`, `--title`, `--version`, `--description`, `--repository`, and `--dry-run`. It does not rewrite unrelated source or historical documentation. When editing by hand, regenerate `package-lock.json` after changing package metadata.

Source translation JSON uses `__MODULE_ID__` as its root key. `build/identity.ts` transforms that root structurally for builds, watch synchronization, and hot responses. Translation text remains authored text. Sass receives `$module-id` from Vite; the source selector `.#{$module-id}` scopes generic `.module-settings` styles. Neither mechanism requires renaming templates or application classes.

The package entry is `main: "module.js"`, and package license metadata is `"SEE LICENSE IN LICENSE"`. Foundry loads the entry listed in `esmodules`. The distribution includes the [project license](../LICENSE) and the [license notices in the README](../README.md#license).

The source manifest retains its boolean `"socket": true`. The runtime convenience alias at `game.modules.get(MODULE_ID).socket` must not become a manifest value. The native query service is canonically available at `game.modules.get(MODULE_ID).api.socket`; see [runtime](runtime.md) for the guarded alias and serialization checks.

## Translation settings

The translation preferences are registered in `src/scripts/features/translation/settings.ts` and are read once per translation run by `readTranslationSettings()`. Every provider keeps its own prefix, and the keys of the previous releases are unchanged, so an existing world keeps its token and preferences after the upgrade.

The module settings window (`src/scripts/applications/module-settings.ts`) shows one tab per provider: the pressed tab writes the `provider` setting, and the panel below renders only the fields of that engine, mapped by `PROVIDER_FIELDS` and saved through `updateSetting()` when the operator leaves the field. Every panel starts with the `enabled` checkbox and the `priority` dropdown of that provider, written with the type of their setting (`boolean` and `number`). The label of the `priority` dropdown carries the note `Used only for the translation chain when enabled.` (`Translation.Settings.ProviderPriority.Note`, rendered by the `isPriority` branch of the template), so the panel does not suggest a second selection rule while the chain is off. The panel also links to the official documentation of that engine, mapped by `PROVIDER_DOCS` and labelled with the provider name, so the operator can read the quota rules of MyMemory, the list of Lingva instances, the LibreTranslate API reference, the DeepL API documentation, or the Microsoft Translator reference without leaving the window. The same window is reachable from the **Configure providers** button that `settings.ts` adds to the module category of Foundry's settings page, and from `api.openSettings()`.

The **Translation chain** checkbox of the window writes `provider-chain`. With the chain off, the active provider translates every document. With the chain on, `provider-factory.ts` builds a `ChainProvider` from the enabled providers ordered by priority.

| Setting                       | Stored key                | Scope | Default                                                  | Effect                                                                                         |
| ----------------------------- | ------------------------- | ----- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Translation Provider          | `provider`                | world | `mymemory`                                               | Engine of the translation, limited to `PROVIDER_IDS`.                                          |
| Source Language               | `source-language`         | world | `en`                                                     | Language of the original text, or `auto` where the provider detects it.                        |
| Target Language               | `target-language`         | world | `DE`                                                     | Language of the translation, limited to `TARGET_LANGUAGE_CODES`.                               |
| Preserve HTML                 | `preserve-html`           | world | on                                                       | Keep the markup, the document links, and the inline rolls.                                     |
| Formality                     | `formality`               | world | `prefer_more`                                            | DeepL register, where the target language supports it.                                         |
| Translate In Place            | `in-place`                | world | off                                                      | Replace the original text instead of creating a translated document.                           |
| Separate Folder               | `separate-folder`         | world | off                                                      | Store translated documents in their own folder.                                                |
| Translate Folder Name         | `translate-folder-name`   | world | off                                                      | Translate the name of the new folder instead of adding the language code.                      |
| Translate Journal Name        | `translate-journal-name`  | world | off                                                      | Translate the names of journals, journal pages, and items instead of adding the language code. |
| Link Redirect                 | `link-redirect`           | world | on                                                       | Open the translated copy of a linked document, when the world has one.                         |
| MyMemory E-mail               | `mymemory-email`          | world | empty                                                    | Address sent to MyMemory to extend its free daily quota.                                       |
| Lingva Instances              | `lingva-instances`        | world | `https://lingva.ml,https://translate.plausibility.cloud` | Base URLs tried in order until one answers.                                                    |
| LibreTranslate Endpoint       | `libretranslate-endpoint` | world | `http://localhost:5000/translate`                        | Full URL of the `/translate` endpoint.                                                         |
| LibreTranslate Token          | `libretranslate-token`    | world | empty                                                    | API key of the LibreTranslate server, when it requires one.                                    |
| DeepL Token                   | `deepl-token`             | world | empty                                                    | Authentication key of the DeepL API account.                                                   |
| DeepL Proxy URL               | `deepl-proxy-url`         | world | empty                                                    | CORS proxy prefix for DeepL; empty means the proxy of this module.                             |
| DeepL Glossary ID             | `deepl-glossary-id`       | world | empty                                                    | Glossary sent as `glossary_id`; empty means no glossary.                                       |
| Microsoft Translator Key      | `microsoft-token`         | world | empty                                                    | Subscription key of the Azure Translator resource.                                             |
| Microsoft Translator Region   | `microsoft-region`        | world | empty                                                    | Region of the Azure resource, sent as `Ocp-Apim-Subscription-Region`.                          |
| Microsoft Translator Endpoint | `microsoft-proxy-url`     | world | empty                                                    | Endpoint prefix of the requests; empty calls Microsoft directly.                               |
| Translation Chain             | `provider-chain`          | world | off                                                      | Try every enabled provider in the order of its priority.                                       |
| MyMemory Enabled              | `mymemory-enabled`        | world | on                                                       | Let MyMemory translate, also inside the chain.                                                 |
| MyMemory Priority             | `mymemory-priority`       | world | `1`                                                      | Place of MyMemory in the chain, from `1` (first) to `10` (last).                               |
| Lingva Enabled                | `lingva-enabled`          | world | on                                                       | Let Lingva translate, also inside the chain.                                                   |
| Lingva Priority               | `lingva-priority`         | world | `2`                                                      | Place of Lingva in the chain, from `1` (first) to `10` (last).                                 |
| LibreTranslate Enabled        | `libretranslate-enabled`  | world | on                                                       | Let LibreTranslate translate, also inside the chain.                                           |
| LibreTranslate Priority       | `libretranslate-priority` | world | `3`                                                      | Place of LibreTranslate in the chain, from `1` (first) to `10` (last).                         |
| DeepL Enabled                 | `deepl-enabled`           | world | on                                                       | Let DeepL translate, also inside the chain.                                                    |
| DeepL Priority                | `deepl-priority`          | world | `4`                                                      | Place of DeepL in the chain, from `1` (first) to `10` (last).                                  |
| Microsoft Translator Enabled  | `microsoft-enabled`       | world | on                                                       | Let Microsoft Translator translate, also inside the chain.                                     |
| Microsoft Translator Priority | `microsoft-priority`      | world | `5`                                                      | Place of Microsoft Translator in the chain, from `1` (first) to `10` (last).                   |

The target language keeps `DE` as its default, the default of the previous releases, because changing it would silently translate the worlds that never changed the setting. The client debug setting (`debug`) stays separate from these world settings.

The **Link Redirect** setting (`link-redirect`, on by default) points the document links of a rendered sheet or chat message to the translated copy in the language of the rendered document, or in the target language when the rendered document is not a copy. `translationLanguageOf()` reads the language of a rendered copy from the same map, so the links inside `pippo_en` open the English copies. `translation-map.ts` keeps the record in the `translation-map` world setting, which is registered with `config: false`, so it has no field in Foundry's settings page and the **Restore defaults** menu leaves it alone: it is the list of the copies the world owns, not a preference. The record is written by `journal-translator.ts`, `item-translator.ts`, and `actor-translator.ts` after `createDocuments`, with the page pairs of a journal entry, and `link-redirect.ts` reads it on `renderApplicationV2` and `renderChatMessageHTML`: it rewrites the `data-uuid` of the `a[data-link]` elements only when the copy still exists, and it forgets a copy deleted through the `deleteJournalEntry`, `deleteJournalEntryPage`, `deleteItem`, and `deleteActor` hooks. The stored HTML of the original is never touched, so removing the module restores the original links.

The provider tokens are world settings, so Foundry keeps them in clear text in the world data, and they travel with a world backup or export. A DeepL request also passes through the configured CORS proxy, which receives the token, the text, and the glossary identifier; a Microsoft Translator request passes through the endpoint prefix when one is set, which receives the key, the region, and the text. Use a dedicated key with a limited quota and rotate it when it may have been exposed.

The provider engines live in `src/scripts/features/translation/providers/` and share the `TranslationProvider` contract: `id`, `supportsNativeHtml`, `maxChunkLength`, `isReady()`, `shouldFallback(error)`, and `translate(request)`. `provider-factory.ts` builds the engine selected in the world, or the `ChainProvider` of the enabled providers when `provider-chain` is on. `translation-pipeline.ts` owns the flow: it protects the Foundry expressions, translates the markup through a provider with a native HTML mode or the text nodes through `foundry-sanitizer.ts`, splits long texts with `chunker.ts`, and restores the protected expressions. The DeepL and Microsoft Translator endpoints, the request spacing, the exponential backoff, and the retry count are constants in `deepl-client.ts`, `microsoft-client.ts`, and `translation-pipeline.ts`.

`chain-provider.ts` tries the engines in order and skips the ones that are not configured. A quota, a daily limit, a rate limit, a rejected key, and an unreachable service are failures of that engine, so `isFallbackError()` hands the request to the next one; a rejected glossary is not, so the run stops with its own message. `isExhaustedError()` marks the engines that need operator action, and the chain does not ask them again until the next run. The chain accepts native HTML only when every engine does, and it cuts the requests at the smallest limit of the chain, so a mixed chain keeps the markup safe. `runTranslation()` reports a world without a usable provider with the `NoProvider` dialog before any request, and `NoProviderEnabledError` covers a caller that builds the chain directly.

`deepl-client.ts` adds `glossary_id` to the request only when **DeepL Glossary ID** is not empty, because DeepL rejects a glossary that has no dictionary for the language pair of the request with a `400`; that status is reported as `GlossaryError`, while a `400` without a glossary stays a generic `TranslationError`. The glossary identifier is not a secret, but the account that owns the token must own the glossary.

`microsoft-client.ts` posts the protected markup to the `translate` endpoint of the Azure service with `api-version=3.0`, the key in `Ocp-Apim-Subscription-Key`, the region of **Microsoft Translator Region** in `Ocp-Apim-Subscription-Region` when it is set, and `textType=html`. The stored language codes are the DeepL ones, so `microsoftLanguage()` lowercases them and maps `ZH` to `zh-Hans`. A `401` and a `403` without the `403001` error code are reported as `InvalidTokenError`, `403001` as `QuotaExceededError`, `429` as `TooManyRequestsError` after the retries, and any other status as a generic `TranslationError`. **Microsoft Translator Endpoint** replaces the endpoint prefix, so a proxy of your own can forward the request when the browser cannot call the service directly.

`network.ts` wraps the `fetch` of the DeepL, Microsoft Translator, MyMemory, and LibreTranslate requests: a rejected promise (CORS, offline machine, unreachable endpoint or proxy) becomes a `ProviderUnavailableError`, which `dialogs.ts` localizes as an unreachable provider, and the original rejection stays in its `cause`. Lingva already maps every instance failure the same way, because it tries the next instance before giving up.

## Configuration file map

| Original Pin Cushion file                                                                             | Active file here   | Adaptation                                                                                                                        |
| ----------------------------------------------------------------------------------------------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| [`.editorconfig`](https://github.com/p4535992/foundryvtt-pin-cushion/blob/master/.editorconfig)       | `.editorconfig`    | UTF-8, LF, spaces, final newline, and whitespace cleanup; indentation matches Prettier, with Markdown line-break spaces preserved |
| [`.eslintignore`](https://github.com/p4535992/foundryvtt-pin-cushion/blob/master/.eslintignore)       | `eslint.config.js` | Global ignores cover generated files; the TypeScript runtime and attributed shim are linted                                       |
| [`.eslintrc.json`](https://github.com/p4535992/foundryvtt-pin-cushion/blob/master/.eslintrc.json)     | `eslint.config.js` | Recommended JavaScript checks and selected semantic rules, with separate Foundry/browser and Node environments                    |
| [`.gitattributes`](https://github.com/p4535992/foundryvtt-pin-cushion/blob/master/.gitattributes)     | `.gitattributes`   | LF normalization and binary asset declarations; no exclusion of the README from source archives                                   |
| [`.gitignore`](https://github.com/p4535992/foundryvtt-pin-cushion/blob/master/.gitignore)             | `.gitignore`       | Actual dependency/output/cache paths, local settings, and secrets; `package-lock.json` stays tracked                              |
| [`.prettierignore`](https://github.com/p4535992/foundryvtt-pin-cushion/blob/master/.prettierignore)   | `.prettierignore`  | Generated output, lockfile, and local settings; maintained documentation and source remain formatable                             |
| [`.prettierrc.json`](https://github.com/p4535992/foundryvtt-pin-cushion/blob/master/.prettierrc.json) | `.prettierrc.json` | Pin Cushion formatting conventions, extended to `.mjs`, `.cjs`, and `.yaml`                                                       |

There are deliberately no inactive `.eslintrc.json` or `.eslintignore` files in
the project root. Their behavior is represented in the active flat configuration.
Change lint rules and ignore patterns in `eslint.config.js`; change formatting in
`.prettierrc.json`.

## Formatting conventions

| File type                              | Indentation | Formatter behavior                                                                     |
| -------------------------------------- | ----------- | -------------------------------------------------------------------------------------- |
| General default                        | 4 spaces    | Preferred print width 120; LF line endings                                             |
| TypeScript, JavaScript, `.mjs`, `.cjs` | 2 spaces    | Prettier with language-specific parsers                                                |
| JSON                                   | 2 spaces    | Prettier's JSON formatter                                                              |
| YAML, `.yml` and `.yaml`               | 2 spaces    | Prettier's YAML formatter                                                              |
| SCSS and CSS                           | 4 spaces    | `scss` parser, with no required formatting pragma                                      |
| HTML                                   | 4 spaces    | `html` parser with whitespace sensitivity set to `ignore`                              |
| Handlebars `.hbs`                      | 4 spaces    | Pin Cushion's `angular` parser convention, with whitespace sensitivity set to `ignore` |

The Handlebars formatter choice does not add Angular to the module or change its
runtime template engine. Foundry still renders the templates with Handlebars.
Review the formatter's diff when introducing new Handlebars constructs; changing
the formatter parser is a separate decision from changing the UI framework.

`.editorconfig` matches these indentation rules rather than asking editors to use
two spaces everywhere while Prettier uses four for templates and styles. Markdown
trailing spaces are preserved because they can represent an intentional line break.

Run the separate checks when development dependencies are installed:

```sh
npm run lint
npm run format:check
```

Use `npm run format` to apply formatting and review the resulting diff. Formatting
is handled by Prettier, not duplicated across ESLint spacing, indentation, quote,
semicolon, and line-length rules.

## ESLint environment boundaries

| Scope                                           | Available globals                                                      |
| ----------------------------------------------- | ---------------------------------------------------------------------- |
| `src/**/*.ts`                                   | Browser and Foundry declarations in tsconfig.json and src/foundry.d.ts |
| `build/`, `tests/`, and root `*.config.*` files | Node globals                                                           |
| `.cjs` files                                    | CommonJS source type; Node globals are scoped to tooling locations     |

The readonly Foundry list is `Hooks`, `game`, `ui`, `foundry`, `CONFIG`, `CONST`,
`canvas`, and `Handlebars`. `BUILD_MODE` is a readonly compile-time value supplied
by the Vite configuration. Add other globals only when the module actually uses
them. Optional integrations can be accessed explicitly through `globalThis`.

Do not add Node globals to a shared configuration block that also matches runtime
source. Flat configuration merges globals, so a later browser block would not
remove `process`, `Buffer`, or `require`. The separate scopes help catch accidental
Node-only code before it reaches Foundry's browser.

The old Pin Cushion ignore file excluded `src/scripts/`; this starter deliberately
lints that directory, including the attributed shim. Isolated runtime tests cover the shim’s behavior.

## Selected semantic rules

The baseline is `@eslint/js` recommended. Existing recommended errors are not
downgraded to warnings by repeating the older configuration's full rule list.

| Rule or group                               | Purpose                                                                                                  |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `array-callback-return`                     | Catch missing return values in transformations such as `map`                                             |
| `eqeqeq` with a null exception              | Require strict equality while allowing the intentional `value == null` check for both null and undefined |
| `no-duplicate-imports`                      | Keep imports and re-exports from the same module consistent                                              |
| `no-eval`, `no-implied-eval`, `no-new-func` | Prevent accidental construction/execution of code from strings                                           |
| `no-new-wrappers`                           | Avoid boxed primitive values                                                                             |
| `no-throw-literal`                          | Prefer error objects over literal values                                                                 |
| `no-var`                                    | Use lexical declarations                                                                                 |
| `no-unused-vars`                            | Report unused code while allowing intentionally ignored names prefixed with `_`                          |
| `no-void` with statement use allowed        | Permit deliberate detached operations such as `void promise.catch(...)`                                  |
| `no-console: off`                           | Allow the module logger and command-line utilities to report useful information                          |

The runtime uses the recommended typescript-eslint rules and strict TypeScript checks with the Foundry v14 declarations.

JavaScript syntax uses the standard ESLint parser with `ecmaVersion: "latest"`.

The official D&D 5e repository's
[`eslint.config.mjs`](https://github.com/foundryvtt/dnd5e/blob/6.1.x/eslint.config.mjs)
supports the use of flat configuration and useful semantic rules such as
`no-duplicate-imports`, `no-var`, `no-implied-eval`, and `no-throw-literal`.
Its project-specific comma, arrow, spacing, JSDoc, and stylistic-plugin conventions
are intentionally separate from this template's Pin Cushion formatting preferences.

## Git and generated files

`package-lock.json` belongs in version control. It records the dependency graph
used by `npm ci`; it is ignored only by the formatter. Dependencies, generated
module output, release artifacts, temporary release staging, Vite caches, test
fixtures, and coverage output are not source files.

`foundryconfig.json` and environment files can contain personal paths or local
configuration. They are ignored; the example configuration is maintained in the
repository. Editor-local directories and ordinary operating-system files are also
ignored.

`.gitattributes` normalizes text to LF and treats binary media as binary. SVGs stay
text files. Release contents are controlled by the packaging machinery in
`build/`, alongside the developer commands. The project does not use
`export-ignore` to remove its README or other
required package files. The
[official D&D 5e `.editorconfig`](https://github.com/foundryvtt/dnd5e/blob/6.1.x/.editorconfig)
also uses UTF-8, LF, spaces, final newlines, and whitespace cleanup; its
[`.gitignore`](https://github.com/foundryvtt/dnd5e/blob/6.1.x/.gitignore)
distinguishes maintained source from generated styles and compendium output.

Keep these decisions independent: Git decides what is maintained, the formatter
decides what it rewrites, ESLint checks the TypeScript runtime and build tools as well as JavaScript tests and configuration, and package
verification decides what is distributed to Foundry.
