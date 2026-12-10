# Changelog

Notable changes to this module are recorded here, following [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- A journal entry without any text now reports that there is nothing to translate instead of creating an empty copy.
- A laboratory scenario in `tests/lab/comprehend_languages.py` that verifies the translation feature in a real Foundry 14 world.

### Changed

- The translation actions share one token check and one failure policy, so a missing token and a DeepL failure are reported the same way from the sheet control, the item control, and the keybinding.
- Fragments without text are kept as they are and are not sent to DeepL.
- The screenshots moved from `img/` to `wiki/img/`, so they are published with the documentation that links them.

### Fixed

- The **Translate Journal Name** setting translates the names of journal pages again, as in the previous releases.
- A page or a description that contains only HTML tags is no longer sent to DeepL as if it had text.

## [14.0.0] - 2026-12-10

### Added

- A translate control in the header of journal entry and item sheets, available to the GM.
- `Alt+T` translates the current text selection into a read-only dialog. The keybinding is configurable in Foundry's controls.
- Typed DeepL failures for an exceeded monthly quota, an invalid token, and rate limiting, each with its own message.
- The module API at `game.modules.get("comprehend-languages").api`, with readiness, status, and settings-window access.
- Versioned guides under `wiki/` for configuration, development, runtime behavior, verification, and releasing.

### Changed

- Rebuilt the module on the TypeScript and Vite toolchain: strict types against the Foundry v14 declarations, `node --test` suites, ESLint, Prettier, and reproducible release packaging.
- Dialogs use `foundry.applications.api.DialogV2` instead of the removed `ui.windows` workflow.
- The manifest declares Foundry compatibility from v12 to v14, verified on v14.
- Translation requests keep the HTML formatting of the source text and convert legacy `@Actor[...]` links to the `@UUID[...]` syntax.

### Removed

- The webpack, Babel, Jest, and Cypress toolchain, together with the vendored Foundry declarations and the semantic-release configuration.
- The **Icon Only** setting. ApplicationV2 header controls are icon buttons with a tooltip, so the option no longer has an effect.
- The `ui.windows` interceptor that added the translate button to legacy `FormApplication` sheets.

### Fixed

- Existing worlds keep their DeepL token and preferences: the stored setting keys (`deepl-token`, `target-language`, `formality`, `in-place`, `separate-folder`, `translate-folder-name`, `translate-journal-name`) are unchanged.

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
