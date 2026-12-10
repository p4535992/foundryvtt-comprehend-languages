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

The DeepL preferences are registered in `src/scripts/features/translation/settings.ts` and are read once per translation run by `readTranslationSettings()`. They keep the keys of the previous releases, so an existing world keeps its token and preferences after the upgrade.

| Setting                | Stored key               | Scope | Default       | Effect                                                                               |
| ---------------------- | ------------------------ | ----- | ------------- | ------------------------------------------------------------------------------------ |
| DeepL Token            | `deepl-token`            | world | empty         | Authentication key of the DeepL API account.                                         |
| Target Language        | `target-language`        | world | `DE`          | DeepL target language, limited to the codes in `TARGET_LANGUAGE_CODES`.              |
| Formality              | `formality`              | world | `prefer_more` | Formal or informal register, where the target language supports it.                  |
| Translate In Place     | `in-place`               | world | off           | Replace the original text instead of creating a translated document.                 |
| Separate Folder        | `separate-folder`        | world | off           | Store translated documents in their own folder.                                      |
| Translate Folder Name  | `translate-folder-name`  | world | off           | Translate the name of the new folder instead of prefixing it.                        |
| Translate Journal Name | `translate-journal-name` | world | off           | Translate the names of journals, journal pages, and items instead of prefixing them. |

The client debug setting (`debug`) stays separate from these world settings. The DeepL endpoint is a constant in `src/scripts/features/translation/deepl-client.ts`; the request spacing, the exponential backoff, and the retry count are constants in the same module.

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
