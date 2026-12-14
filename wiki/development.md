# Development

Vite builds the TypeScript runtime into the ES module that Foundry loads. Node 24 runs the TypeScript development tools in `build/` directly. `npm run typecheck` checks the browser code and the Node tools using separate TypeScript configurations.

## Project layout

| Source                   | Purpose                                                  | Built location                                    |
| ------------------------ | -------------------------------------------------------- | ------------------------------------------------- |
| `src/module.json`        | Module identity, compatibility, and resource paths       | `dist/<module-id>/module.json`                    |
| `src/module.ts`          | Runtime entry point                                      | `dist/<module-id>/module.js`                      |
| `src/scripts/`           | Hooks, settings, API, UI, and integrations               | Bundled into the entry or generated chunks        |
| `src/styles/module.scss` | Module styles                                            | `dist/<module-id>/styles/module.css`              |
| `src/lang/`              | Translation JSON                                         | `dist/<module-id>/lang/`                          |
| `src/templates/`         | Handlebars templates                                     | `dist/<module-id>/templates/`                     |
| `src/assets/`            | Images and other static assets                           | `dist/<module-id>/assets/`                        |
| `packs-src/<pack-name>/` | Optional compendium source JSON                          | Compiled separately into the manifest's pack path |
| `build/`                 | Development commands, Vite builds, and release packaging | Excluded from the module                          |
| `wiki/`                  | Development and runtime documentation                    | `dist/<module-id>/wiki/`                          |

The build copies static resources explicitly. It transforms the `__MODULE_ID__` language root structurally and shares that transformation with watch mode and the hot proxy; it does not perform text replacement inside translation values. Vite injects the validated module id as Sass `$module-id`. It does not expose the whole `src` directory as a public directory, and it does not copy TypeScript sources or pack source JSON into the distribution. README, CHANGELOG, and license notices are included.

Assets imported through TypeScript or styles are emitted under `scripts/generated-assets/`. This separate namespace keeps Vite-generated files safe when the static `assets/` directory is synchronized.

Every file under `src/lang/` keeps the keys of `lang/en.json`, which is the source language, and `src/module.json` declares each one under `languages` with a `lang` code that `Intl` accepts and a `name` in that language. `build/check-source.ts` validates the root namespace and the structure of every declared file, while Foundry falls back to English for a key a translation does not provide.

Keep runtime imports relative and use the `.ts` extension for TypeScript modules. Read runtime identity from the literal exports in `src/scripts/constants.ts`. Keep `MODULE_ID`, `MODULE_TITLE`, and `MODULE_VERSION` consistent with `src/module.json` and `package.json`. `build/identity.ts` validates that three-file contract before generating resources.

### Translation source tree

```text
src/
  module.json                 Module identity, compatibility, and resource lists
  foundry.d.ts                Foundry globals and the module API types
  module.ts                   Styles and lifecycle entry point
  lang/                       English source strings and the shipped translations, under the module namespace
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
      settings.ts             Provider settings registration and access
      api-translation.ts      Translation by UUID and by text, without a sheet
      translation-pipeline.ts Provider-agnostic translation of HTML and text
      translation-run.ts      Token check and failure policy of the actions
      html-text.ts            Plain text, paragraphs, and escaping of HTML
      foundry-sanitizer.ts    Foundry placeholders and text-node translation
      chunker.ts              Split of a long text into provider requests
      providers/              MyMemory, Lingva, LibreTranslate, DeepL, Microsoft Translator, and the chain
      deepl-client.ts         DeepL requests, retries, and typed failures
      microsoft-client.ts     Microsoft Translator requests, retries, and typed failures
      network.ts              Request helper that reports a blocked provider
      errors.ts               Typed translation failures
      dialogs.ts              Result, confirmation, and failure dialogs
      naming.ts               Name of a translated document
      folders.ts              Folder of a translated document
      timing.ts               Shared delay between requests and pages
      journal-translator.ts   Journal entry translation
      item-translator.ts      Item description translation
      actor-translator.ts     Actor biography translation
      translation-map.ts      Record of the translated copies of the world
      link-redirect.ts        Links that open the translated copy
      selection-translator.ts Selected text translation
      header-controls.ts      Sheet control and keybinding registration
build/                        TypeScript development, build, and release scripts
tests/                        Node test runner suites
wiki/                         Configuration, development, runtime, and release guides
wiki/img/                     Screenshots used by the README and the guides
```

### Translations

`src/lang/en.json` is the source language of the module. The shipped files keep the same keys in German, Spanish, French, Italian, Japanese, and Brazilian Portuguese, and `src/module.json` declares each one so Foundry offers it in its language dropdown. Foundry falls back to English for a key that a translation does not provide. The build replaces the `__MODULE_ID__` root of every file with the module id, so a translation never names the module directly.

## Local setup

Use Node.js 24.14.1 or later on the Node 24 line selected by `.nvmrc` and npm 11.9.0 with the committed lockfile. Run `npm ci` and copy `foundryconfig.example.json` to `foundryconfig.json`. Foundry runs the generated `module.js` without these tools.

Set `dataPath` to the **Data directory**, such as `/home/example/FoundryVTT/Data`, rather than the parent directory. The link command uses `Data/modules`; the launcher passes the parent to Foundry's `--dataPath` argument.

```json
{
    "dataPath": "/home/example/FoundryVTT/Data",
    "foundryUrl": "http://127.0.0.1:30000",
    "vitePort": 30001,
    "defaultVersion": "14",
    "versions": {
        "14": {
            "entry": "/home/example/foundryvtt-14/main.js",
            "args": []
        }
    }
}
```

`entry` must identify the actual Node entry point in your installation. The launcher uses the current Node executable by default. Add `executable` to select a different Node installation, or specify a desktop executable and omit `entry` to launch the desktop application. A version profile can provide its own `dataPath` to keep test worlds separate. The launcher passes arguments directly to the child process without a shell.

`foundryUrl` is the URL of the running Foundry server. It is used by the Vite proxy. `vitePort` is the local proxy port. These settings do not change Foundry's own listening port; configure Foundry or pass an appropriate argument in the version profile.

```sh
npm run dev
npm run link
npm run foundry -- --version 14
```

The first command builds the module. The second links `dist/<module-id>` into `Data/modules/<module-id>`. The third starts your configured Foundry installation. Enable the module in a development world.

On Windows, the link command creates a directory junction. Running it again with the same target is harmless. It refuses to replace a real directory or silently repoint an existing link.

## Rename a template copy

Use explicit options; there is no interactive prompt:

```sh
npm run rename-module -- --id my-module --title "My Module" --version 14.0.0 --description "My Foundry module." --repository example/my-module --dry-run
npm run rename-module -- --id my-module --title "My Module" --version 14.0.0 --description "My Foundry module." --repository example/my-module
```

The module id must begin with a lowercase letter and use lowercase letters, numbers, and hyphens. `--repository` accepts `owner/repository` or a GitHub HTTPS URL. If omitted, existing repository URLs are retained.

The command targets exactly `src/module.json`, `package.json`, and `src/scripts/constants.ts`, plus generated name/version/license metadata at the root of `package-lock.json`. `--version` synchronizes the three versions and version-specific release URLs. Each identity constant must have exactly one exported string-literal declaration; computed or missing declarations fail before files are written.

Repository metadata changes only when `--repository` is supplied. The command preserves documentation, changelog history, upstream provenance, language source, styles, binary assets, pack data, and unrelated code. Language namespaces and CSS scoping follow the identity through the build. Review the three authored files and generated lock metadata, rebuild, and create the link for the new id. A release also needs its own manually curated changelog entry.

## Manifest defaults

The example module targets Foundry generation 14. `minimum`, `verified` and `maximum` are all `"14"`. The maximum prevents installation or activation on a later generation. When deriving a module, set verified compatibility according to your own runtime tests and review the upper limit on each Foundry upgrade.

Keep `esmodules` pointed at the bundled entry point. Empty `scripts`, `packs`, `packFolders` and `media` arrays provide places to add resources. `persistentStorage` is false until a module needs a persistent package storage directory. The manifest includes repository, README, license, bug tracker and changelog URLs.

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

## Build modes

| Command         | Behavior                                                                                    |
| --------------- | ------------------------------------------------------------------------------------------- |
| `npm run dev`   | One development build, source maps, readable JavaScript, and a development lock file        |
| `npm run watch` | Development build followed by TypeScript/style rebuilds and static-resource synchronization |
| `npm run hot`   | Local Vite proxy, CSS hot updates, and full-page reloads for runtime/static changes         |
| `npm run stage` | Compact local build with the development lock retained                                      |
| `npm run build` | Compact production build without the development lock                                       |
| `npm run clean` | Remove generated files for this module while preserving live compendium packs               |

`BUILD_MODE` is an explicit compile-time constant. Do not infer the configured build mode from `import.meta.env.DEV`: Vite's `--mode development` and `NODE_ENV` are separate settings.

### Watch mode

```sh
npm run watch
```

Vite rebuilds TypeScript and styles. A resource watcher also synchronizes new, changed, and deleted files in `src/lang`, `src/templates`, and `src/assets`, together with `src/module.json`. Reload Foundry after changes.

If you change the module id, stop the watcher, rebuild, and create the new link before restarting. A running watcher refuses to write a new identity into the old module directory.

### Hot mode

Build and link the module once, start Foundry, then run:

```sh
npm run hot
```

Open the Vite URL, normally `http://127.0.0.1:30001`, instead of the direct Foundry URL. Requests outside this module are proxied to Foundry, including its socket connection.

Styles update in place. Runtime TypeScript, manifest, translation, template, and asset changes reload the page. A full reload recreates the hooks and application state. The dev proxy serves a virtual module entry and stylesheet response, so it does not create dummy files in the repository root.

### Output ownership and custom destinations

Builds use `dist/<module-id>`. An ownership marker beside that directory identifies it as generated by this checkout. Cleanup refuses an existing nonempty directory without a matching marker, and it refuses an output directory that is itself a symbolic link.

To build elsewhere:

```sh
npm run build -- --out-root .local-build
```

This produces `.local-build/<module-id>`. Existing sibling directories are not cleaned. Every normal build preserves `packs/` inside its managed module directory, including changes made in Foundry. Release preparation uses a separate staging directory so those editable packs are not accidentally packaged.

## Optional compendium packs

The starter has no required packs. For each pack, add a manifest definition using a unique name and a path such as `packs/example`. Store its editable source JSON under `packs-src/example`. Use the JSON format produced by `unpack` and preserve the CLI’s `_key` fields and the Foundry document IDs.

```sh
npm run pack
npm run unpack
```

`pack` uses the official Foundry CLI to compile source JSON into `dist/<module-id>/packs/example`. `unpack` extracts the built pack back into its source directory, keeping diffs clean when only volatile metadata changed. Declared packs with missing input directories fail with a useful error; they are not silently skipped.

Both commands refuse to replace existing output unless you pass `--force`. Close the Foundry world using the pack before either operation. Unpack changes made in Foundry before rebuilding a pack from source.

```sh
npm run unpack -- --force
npm run pack -- --force
```

These are separate operations for different directions of work; run the one that corresponds to the content you want to preserve. For a newly created pack, make its initial content in Foundry, close the world, and unpack it to create the source JSON.

Use `--pack example` to select one declared pack by name; omitting it processes all declared packs. Both commands accept `--out-root` to target a different module build. Pack sources remain outside `src` and are excluded from the installed module.

## Types and API documentation

| Command               | Output                                                                                                                   |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `npm run types`       | Generate TypeScript declarations in `.generated/types/`.                                                                 |
| `npm run types:check` | Generate declarations and compile a strict consumer against them, including calls that should be rejected.               |
| `npm run docs`        | Generate the searchable TypeDoc reference at `.generated/reference/index.html`. Documentation warnings fail the command. |

Document the public TypeScript API with doc comments and keep types in the signatures. The ordinary source and build-tool checks keep `strict` and `noEmit`. A separate configuration emits declarations from the runtime sources. To use the declarations, configure the same Foundry SDK types and module resolution as the template. Vite produces the installable JavaScript. Generated types and HTML stay outside the distribution. After changing a public method, update its documentation and the example in `tests/types/`.

## Verification

```sh
npm run check
```

Install the locked dependencies with `npm ci` before running the checks. When packs are declared, `npm run check` compiles them from `packs-src/` in a temporary directory and verifies them together with the production build. Use `npm run verify:package` to validate the actual contents of an already built and packed installation. They exercise rename behavior with binary assets, cleanup ownership, symlink safety, resource watching, argument handling, and pack path/overwrite checks. Runtime tests verify module behavior using controlled Foundry substitutes. They do not replace a real Foundry smoke test.

After dependencies are installed, verify that both development and production builds contain every manifest resource. In Foundry 14, open the settings application, change the client debug setting, reload, and repeat as a player. Verify the API and socket paths, caller policies, per-user results, and runtime manifest serialization described in the runtime guide. Check that repeated open/close cycles do not add duplicate listeners. For hot mode, test a CSS change and a TypeScript change separately. If adding packs, perform a real CLI pack/unpack round trip with stable document ids before releasing content.

For an isolated build, replace the example version and repository in the `release:prepare` command in the [command table](#development-commands). The Create Release workflow requires that version as a manual input and validates the matching dated changelog entry; the three source identity versions must still agree with one another for development builds. See [releasing](releasing.md) for publication instructions. Preparing files locally does not publish a release or notify an external service.

## Module API

Macros and other modules reach the API at `game.modules.get("comprehend-languages").api` after Foundry's `init` hook.

```js
const api = game.modules.get("comprehend-languages").api;
await api.whenReady;
await api.openSettings();

// The GM can translate a document by UUID, without opening its sheet.
const outcome = await api.translate("JournalEntry.abc123", { inPlace: true });
```

`ModuleApi` exposes `id`, `title`, `version`, `ready`, `status`, `error`, `whenReady`, `open()`, `openSettings()`, `getStatus()`, `translate()`, `translateText()`, and the canonical `socket` service. See the [API reference](api/api.md) and [runtime behavior](runtime.md).

## Testing and quality

`npm test` runs the behavioral suites with Node's built-in test runner. They cover the module lifecycle and settings registration, the native socket service and its compatibility adapter, the release tooling, the DeepL request handling, the Microsoft Translator request handling, the five provider engines, the Foundry placeholders, the chunker, the translation pipeline, the translation error mapping, the record of the translated copies, and the link redirect.

`npm run check` runs the full gate: typecheck, lint, formatting, declaration generation, TypeDoc, tests, production build, and the distribution checks. Build-time checks do not replace a Foundry runtime check: test the module in a clean v14 world with the provider you actually use before publishing.

The runtime check runs in the private Foundry laboratory, which owns its scenarios: they live in its `scenarios/modules/comprehend-languages/` directory rather than in this repository, because the runner validates each scenario against the module and the system it belongs to. Install the build with `lab.py prepare --module-dist dist/comprehend-languages`, then run from the laboratory root:

```sh
npm run smoke -- dnd5e --module comprehend-languages --scenario modules/comprehend-languages/dnd5e/comprehend_languages --enable
npm run smoke -- dnd5e --module comprehend-languages --scenario modules/comprehend-languages/common/comprehend_languages_providers --enable
```

`comprehend_languages` verifies the API contract, the settings, the keybinding, the sheet control, the token dialog, and the "nothing to translate" notice, and it exercises the translation pipeline with a stubbed DeepL endpoint when the world has no token. `comprehend_languages_providers` stubs every provider and checks what each engine receives (including the DeepL glossary), the chunking, the provider tabs of the settings window, and the order of the translation chain. The [verification record](verification.md#local-laboratory-run-on-foundry-14371) lists the results, the live DeepL run, and the remaining gaps.

### Provider connectivity

`network.ts` reports a rejected fetch as an unreachable provider. The dialog asks the user to check their endpoint or instances. The original cause stays in the console. The automated checks do not cover the live CORS behavior of MyMemory, Lingva or LibreTranslate.

## README guidelines

Write the [README](../README.md) for GMs and players. Keep installation, configuration, examples, compatibility, support and credits there. When updating the project or importing template changes, keep the source layout, internal implementation, build commands, checks and release instructions in this guide. Record release history in [CHANGELOG.md](../CHANGELOG.md).
