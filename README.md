# Comprehend Languages

![Latest Release Download Count](https://img.shields.io/github/downloads/p4535992/foundryvtt-comprehend-languages/latest/module.zip?color=2b82fc&label=DOWNLOADS&style=for-the-badge)
![Foundry Core Compatible Version](https://img.shields.io/badge/dynamic/json.svg?url=https%3A%2F%2Fraw.githubusercontent.com%2Fp4535992%2Ffoundryvtt-comprehend-languages%2Fmaster%2Fsrc%2Fmodule.json&label=Foundry%20Version&query=$.compatibility.verified&colorB=orange&style=for-the-badge)
![Latest Version](https://img.shields.io/badge/dynamic/json.svg?url=https%3A%2F%2Fraw.githubusercontent.com%2Fp4535992%2Ffoundryvtt-comprehend-languages%2Fmaster%2Fsrc%2Fmodule.json&label=Latest%20Release&prefix=v&query=$.version&colorB=red&style=for-the-badge)

[![TypeScript](https://img.shields.io/badge/source-TypeScript-3178c6)](https://www.typescriptlang.org/)
[![Foundry VTT](https://img.shields.io/badge/Foundry_VTT-v14_target-orange)](https://foundryvtt.com/api/v14/)
[![Vite](https://img.shields.io/badge/build-Vite-646cff)](https://vite.dev/guide/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

## Summary

Comprehend Languages translates Foundry VTT journal entries and item descriptions with the [DeepL API](https://www.deepl.com/pro#developer). A GM opens a journal entry or an item, uses the translate control in the sheet header, and the module writes the translation in place or into a new document named `<LANG>_<original name>`.

The module was created with [PDF to Foundry](https://gitlab.com/fryguy1013/pdftofoundry) in mind: it turns imported English adventure text into the GM's language while keeping the HTML formatting of the source.

The current module and package version is **14.0.0**. The manifest declares Foundry VTT compatibility from v12 to v14, verified on v14. See [verification](wiki/verification.md) for the automated checks.

> This module is under maintenance. Bug fixes are welcome, new features are not planned.

## Features

- Translate a journal entry, including all its pages, from the sheet header. The control is visible to the GM only.
- Translate the description of an item, using `system.description.value` or `system.description` depending on the game system.
- Translate the current text selection with `Alt+T` into a read-only dialog. These translations are not persisted.
- Keep HTML formatting, and convert legacy `@Actor[...]`-style links to the `@UUID[...]` syntax.
- Replace the original text in place, or create a translated copy named `<LANG>_<name>`.
- Collect translated documents in their own folder, optionally translating the folder name too.
- Choose the DeepL target language and the formality of the translation.
- Report an exceeded monthly quota, an invalid token, and rate limiting with their own messages.
- Expose a module API at `game.modules.get("comprehend-languages").api`, with readiness, status, and settings-window access.

## Requirements

| Requirement       | Version/source                                                | Why it is needed                   |
| ----------------- | ------------------------------------------------------------- | ---------------------------------- |
| Foundry VTT       | v12 to v14, verified on v14                                   | Runtime                            |
| DeepL API account | Free or Pro, [DeepL API](https://www.deepl.com/pro#developer) | Translations                       |
| Node.js           | 24.14.1 or later, per `.nvmrc` and `engines`                  | Development and release tools only |
| npm               | 11.9.0 with the committed `package-lock.json`                 | Reproducible installs              |

Foundry runs the generated `module.js`. Node, TypeScript, Vite, Sass, and the linting tools are development dependencies.

## Installation

It is always easiest to install modules from the in-game add-on browser.

To install this module manually:

1. Inside the Foundry "Configuration and Setup" screen, click "Add-on Modules".
2. Click "Install Module".
3. In the "Manifest URL" field, paste the manifest of the release you want:
   `https://github.com/p4535992/foundryvtt-comprehend-languages/releases/latest/download/module.json`
4. Click "Install" and wait for the installation to complete.
5. Enable the module in game using the "Manage Module" button.

The maintained fork publishes the same assets from `https://github.com/STBaf/fvtt-comprehend-languages/releases/latest/download/module.json`.

### libWrapper

The module ships an optional [libWrapper](https://github.com/ruipin/fvtt-lib-wrapper) integration for features that need to wrap Foundry core methods. Installing libWrapper is optional, and the translation feature does not require it.

## Configure DeepL

A bit of setup work is required before the module functions.

1. Create a DeepL API Free account at [DeepL](https://www.deepl.com/pro#developer). The Free plan covers 500,000 characters per month, which is more than a typical adventure needs. A credit card is required during registration and is not charged unless the account is upgraded to Pro.
2. Open the DeepL account settings and copy the "Authentication Key for DeepL API".

![DeepL token](wiki/img/deepl-token-copy.png)

3. Enable the module in your world, open **Configure Settings → Module Settings**, and paste the key into **DeepL Token**. The same page holds the translation preferences.

![Module settings](wiki/img/settings.png)

The settings are stored per world and keep the keys of the previous releases, so an existing world keeps its token and preferences after the upgrade.

| Setting                | Stored key               | Default       | Effect                                                                               |
| ---------------------- | ------------------------ | ------------- | ------------------------------------------------------------------------------------ |
| DeepL Token            | `deepl-token`            | empty         | Authentication key of the DeepL API account.                                         |
| Target Language        | `target-language`        | `DE`          | DeepL target language of the translation.                                            |
| Formality              | `formality`              | `prefer_more` | Formal or informal register, where the target language supports it.                  |
| Translate In Place     | `in-place`               | off           | Replace the original text instead of creating a translated document.                 |
| Separate Folder        | `separate-folder`        | off           | Store translated documents in their own folder.                                      |
| Translate Folder Name  | `translate-folder-name`  | off           | Translate the name of the new folder instead of prefixing it.                        |
| Translate Journal Name | `translate-journal-name` | off           | Translate the names of journals, journal pages, and items instead of prefixing them. |

## Use the module

Open a journal entry or an item. A **Translate** control appears in the sheet header for the GM.

![Example translation](wiki/img/example-translation.png)

The module keeps the HTML formatting of the source text. Depending on the settings, it either replaces the original text or creates a new document:

- a translated copy is named `<LANG>_<original name>`, where `<LANG>` is the two-letter target language code;
- with **Translate Journal Name** enabled, the copy and its journal pages use the translated names instead;
- with **Separate Folder** enabled, the copy is stored in a folder named after the original folder, and the folder is created when it does not exist yet.

Journal pages are translated one at a time, with a short pause between them to stay inside the DeepL rate limits. Pages without text are copied unchanged, and a journal without any text reports that there is nothing to translate instead of creating an empty copy.

### Hotkey translation of selected text

Select any text in a journal entry, an item description, or the chat, then press `Alt+T`. A dialog opens with the translation. The keybinding is configurable in Foundry's **Configure Controls** page. These translations are not persisted: closing the dialog discards them.

## DeepL CORS proxy

Because of DeepL's CORS policy, browsers block the translation responses. The module routes its requests through the proxy `https://deepl-api-proxy.stbaf.de/v2/translate?`, which adds the missing CORS header.

Your API key, the text you request to be translated, and the response pass through that proxy. The proxy address is not configurable at the moment, so do not use this module if you do not trust that service.

## Development commands

Install the dependencies with `npm ci`. In a local clone, the install also enables a Git pre-commit hook that formats staged files with Prettier.

| Command                                                           | Purpose                                                                                     |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `npm run dev`                                                     | Create one development build with source maps.                                              |
| `npm run watch`                                                   | Rebuild while source and copied resources change.                                           |
| `npm run hot`                                                     | Start Vite's local proxy to the running Foundry server.                                     |
| `npm run build`                                                   | Create the production distribution in `dist/`.                                              |
| `npm run link`                                                    | Link `dist/comprehend-languages/` into the configured Foundry Data directory.               |
| `npm run foundry -- --version 14`                                 | Launch a configured Foundry installation.                                                   |
| `npm run typecheck`                                               | Check strict runtime types against the Foundry v14 declarations.                            |
| `npm run lint`                                                    | Check TypeScript sources, JavaScript tests and configuration, and JSON conventions.         |
| `npm run format`                                                  | Format project text files with Prettier.                                                    |
| `npm run format:check`                                            | Check formatting without changing files.                                                    |
| `npm test`                                                        | Run the behavioral tests with Node's built-in test runner.                                  |
| `npm run types`                                                   | Generate declarations from the TypeScript sources.                                          |
| `npm run docs`                                                    | Generate the TypeDoc HTML reference.                                                        |
| `npm run verify:package`                                          | Validate a built module and its manifest paths.                                             |
| `npm run check`                                                   | Run typecheck, lint, formatting, declarations, docs, tests, build, and distribution checks. |
| `npm run release:prepare -- --tag 14.0.0 --repository OWNER/REPO` | Prepare the release assets for a version.                                                   |
| `npm run upstream:check`                                          | Compare the approved template files with the recorded baseline.                             |

Copy `foundryconfig.example.json` to `foundryconfig.json` and set the local paths before using `npm run link` or `npm run foundry`. Its `dataPath` is Foundry's **Data directory**, which contains `modules`, `systems`, and `worlds`.

See [development](wiki/development.md) for watch mode, identity validation, and project conventions, and [releasing](wiki/releasing.md) for the publication workflow.

## Project structure

```text
src/
  module.json                 Module identity, compatibility, and resource lists
  foundry.d.ts                Foundry globals and the module API types
  module.ts                   Styles and lifecycle entry point
  lang/en.json                English strings under the module namespace
  styles/module.scss          Sass styles with the injected module id
  templates/                  Handlebars templates
  assets/                     Module artwork
  scripts/
    constants.ts              Identity constants and derived paths
    api.ts                    ModuleApi class and readiness contract
    logger.ts                 Module-scoped diagnostics
    settings.ts               Client debug setting
    handlebars-helpers.ts     Module-scoped Handlebars helper registry
    socket/                   Native Foundry 14 query service and handlers
    hooks/                    init, setup, and ready registration
    applications/             ModuleSettingsApplication
    features/translation/
      settings.ts             DeepL settings registration and access
      deepl-client.ts         DeepL requests, HTML splitting, and retries
      errors.ts               Typed translation failures
      dialogs.ts              Result, confirmation, and failure dialogs
      naming.ts               Name of a translated document
      folders.ts              Folder of a translated document
      timing.ts               Shared delay between requests and pages
      translation-run.ts      Token check and failure policy of the actions
      journal-translator.ts   Journal entry translation
      item-translator.ts      Item description translation
      selection-translator.ts Selected text translation
      header-controls.ts      Sheet control and keybinding registration
build/                        TypeScript development, build, and release scripts
tests/                        Node test runner suites
tests/lab/                    Scenario for the local Foundry laboratory
wiki/                         Configuration, development, runtime, and release guides
wiki/img/                     Screenshots used by the README and the guides
```

## Module API

Macros and other modules reach the API at `game.modules.get("comprehend-languages").api` after Foundry's `init` hook.

```js
const api = game.modules.get("comprehend-languages").api;
await api.whenReady;
await api.openSettings();
```

`ModuleApi` exposes `id`, `title`, `version`, `ready`, `status`, `error`, `whenReady`, `open()`, `openSettings()`, `getStatus()`, and the canonical `socket` service. See the [API reference](wiki/api/api.md) and [runtime behavior](wiki/runtime.md).

## Testing and quality

`npm test` runs the behavioral suites with Node's built-in test runner. They cover the module lifecycle and settings registration, the native socket service and its compatibility adapter, the release tooling, the DeepL request handling and HTML splitting, and the translation error mapping.

`npm run check` runs the full gate: typecheck, lint, formatting, declaration generation, TypeDoc, tests, production build, and the distribution checks. Build-time checks do not replace a Foundry runtime check: test the module in a clean v14 world with a valid DeepL token before publishing.

The scenario in `tests/lab/comprehend_languages.py` performs that runtime check in the local Foundry laboratory. Install the build with `lab.py prepare --module-dist dist/comprehend-languages`, then run:

```sh
npm run smoke -- dnd5e --module comprehend-languages --scenario <path>/tests/lab/comprehend_languages.py --enable
```

It verifies the API contract, the settings, the keybinding, the sheet control, the token dialog, and the "nothing to translate" notice, and it exercises the translation pipeline with a stubbed DeepL endpoint when the world has no token. The [verification record](wiki/verification.md#local-laboratory-run-on-foundry-14371) lists the results and the remaining gaps.

## Documentation

| Guide                                  | Content                                                       |
| -------------------------------------- | ------------------------------------------------------------- |
| [Configuration](wiki/configuration.md) | Identity files, settings, formatting, and local configuration |
| [Development](wiki/development.md)     | Build commands, watch mode, types, and conventions            |
| [Runtime](wiki/runtime.md)             | Lifecycle, public API, socket service, and applications       |
| [API reference](wiki/api/api.md)       | Public API for macros and integrations                        |
| [Verification](wiki/verification.md)   | Automated checks and runtime smoke tests                      |
| [Releasing](wiki/releasing.md)         | Changelog rules, release assets, and publication              |
| [Upstream](wiki/upstream.md)           | Comparing the template baseline with the recorded hashes      |

## Issues

Report bugs and feature requests in the [issue tracker](https://github.com/p4535992/foundryvtt-comprehend-languages/issues).

## License

- **Module** — MIT License. See the [project license](LICENSE).
- **Bundled libWrapper shim** — MIT License. Copyright © 2021 fvtt-lib-wrapper Rui Pinheiro. The module adapts the compatibility shim in `src/scripts/lib/libwrapper-shim.ts`; see the [upstream shim license](https://github.com/ruipin/fvtt-lib-wrapper/blob/master/shim/LICENSE).
- **Optional libWrapper module** — the separately installed library uses the GNU Lesser General Public License, version 3. See the [libWrapper project](https://github.com/ruipin/fvtt-lib-wrapper) and its [license](https://github.com/ruipin/fvtt-lib-wrapper/blob/master/LICENSE).
- **Foundry Virtual Tabletop** — the platform has its own [End User License Agreement](https://foundryvtt.com/article/license/), including the Limited License for Package Development.
