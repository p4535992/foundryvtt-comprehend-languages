# Comprehend Languages

![Latest Release Download Count](https://img.shields.io/github/downloads/p4535992/foundryvtt-comprehend-languages/latest/module.zip?color=2b82fc&label=DOWNLOADS&style=for-the-badge)
![Foundry Core Compatible Version](https://img.shields.io/badge/dynamic/json.svg?url=https%3A%2F%2Fraw.githubusercontent.com%2Fp4535992%2Ffoundryvtt-comprehend-languages%2Fmaster%2Fsrc%2Fmodule.json&label=Foundry%20Version&query=$.compatibility.verified&colorB=orange&style=for-the-badge)
![Latest Version](https://img.shields.io/badge/dynamic/json.svg?url=https%3A%2F%2Fraw.githubusercontent.com%2Fp4535992%2Ffoundryvtt-comprehend-languages%2Fmaster%2Fsrc%2Fmodule.json&label=Latest%20Release&prefix=v&query=$.version&colorB=red&style=for-the-badge)

[![TypeScript](https://img.shields.io/badge/source-TypeScript-3178c6)](https://www.typescriptlang.org/)
[![Foundry VTT](https://img.shields.io/badge/Foundry_VTT-v14_target-orange)](https://foundryvtt.com/api/v14/)
[![Vite](https://img.shields.io/badge/build-Vite-646cff)](https://vite.dev/guide/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

## Summary

Comprehend Languages translates Foundry VTT journal entries, item descriptions, and actor biographies with a translation provider of your choice: [MyMemory](https://mymemory.translated.net/), [Lingva](https://github.com/thedaviddelta/lingva-translate), [LibreTranslate](https://libretranslate.com/), the [DeepL API](https://www.deepl.com/pro#developer), or [Microsoft Translator](https://learn.microsoft.com/en-us/azure/ai-services/translator/). A GM opens a journal entry, an item, or an actor, uses the translate control in the sheet header, and the module writes the translation in place or into a new document named `<original name>_<LANG>`.

The module was created with [PDF to Foundry](https://gitlab.com/fryguy1013/pdftofoundry) in mind: it turns imported English adventure text into the GM's language while keeping the HTML formatting of the source, the document links, and the inline rolls.

The current module and package version is **14.0.0**. The manifest requires Foundry VTT v14, the generation the module is verified on. See [verification](wiki/verification.md) for the automated checks.

> This module is under maintenance. Bug fixes are welcome, new features are not planned.

## Features

- Translate a journal entry, including all its pages, from the sheet header. The control is visible to the GM only.
- Translate the description of an item, using `system.description.value` or `system.description` depending on the game system.
- Translate the biography of an actor, using the biography field of the game system and keeping its HTML.
- Translate the current text selection with `Alt+T` into a read-only dialog. These translations are not persisted.
- Choose the provider: MyMemory without an account, Lingva with a list of public instances, a LibreTranslate endpoint of your own, DeepL with an API token, or Microsoft Translator with an Azure key.
- Show the five providers in the module settings window as tabs, each with its enabled checkbox, its chain priority, the configuration it still needs, and a link to its official documentation.
- Enable a provider per world and order the enabled ones by priority, so a translation chain tries the next engine when one has no key, has finished its quota, or cannot be reached.
- Report a world without any enabled provider with a warning instead of a request nobody can answer.
- Keep HTML formatting, document links, and inline rolls: `@UUID[...]`, `@Actor[...]`, and `[[/r 2d6]]` are protected before the request and restored afterwards.
- Replace the original text in place, or create a translated copy named `<name>_<LANG>`.
- Open the translated copy from a link: a link to a journal entry, a journal page, an item, or an actor opens the copy in the language of the document you are reading, or in the target language, when the world has one, while the stored content keeps its original links.
- Collect translated documents in their own folder, optionally translating the folder name too.
- Choose the source and target language, the provider settings, the formality of the DeepL translation, and the DeepL glossary applied to it.
- Report an exceeded quota, an exhausted daily limit, an invalid token, an unreachable provider, and rate limiting with their own messages.
- Expose a module API at `game.modules.get("comprehend-languages").api`, with readiness, status, settings-window access, and translation of a document by UUID or of a text fragment without opening a sheet.

## Requirements

| Requirement        | Version/source                                | Why it is needed                   |
| ------------------ | --------------------------------------------- | ---------------------------------- |
| Foundry VTT        | v14, verified on v14                          | Runtime                            |
| Translation source | MyMemory, Lingva, LibreTranslate, or DeepL    | Translations                       |
| Node.js            | 24.14.1 or later, per `.nvmrc` and `engines`  | Development and release tools only |
| npm                | 11.9.0 with the committed `package-lock.json` | Reproducible installs              |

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

## Configure a translation provider

MyMemory works without any setup and is the default provider. The other providers need a little configuration.

| Provider       | Setup                                                                                                                                                                                                               |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MyMemory       | Nothing. Add an address in **MyMemory E-mail** to extend the free daily quota.                                                                                                                                      |
| Lingva         | Nothing, as long as a public instance answers. List the base URLs in **Lingva Instances**, separated by commas, to control the fallback order.                                                                      |
| LibreTranslate | A server you can reach, for example `http://localhost:5000/translate`, in **LibreTranslate Endpoint**. Add **LibreTranslate Token** when the server requires an API key.                                            |
| DeepL          | A DeepL API account. Create one at [DeepL](https://www.deepl.com/pro#developer), copy the "Authentication Key for DeepL API", and paste it into **DeepL Token**. The Free plan covers 500,000 characters per month. |

The DeepL account page shows the key to copy and the plan of the account:

![DeepL token](wiki/img/deepl-token-copy.png)

![DeepL plans](wiki/img/deepl-account-creation.png)

Enable the module in your world and open **Configure Settings → Module Settings**. The **Comprehend Languages** category holds the provider selector, the languages, and the output options, and the **Configure providers** button at the top of the category opens the module window.

### Choose the provider

The module settings window shows one tab per provider. Press a tab to open the panel of that engine and to make it the active one for the world; the panel shows only the settings of that provider, with the hint of each field. The selected tab is highlighted, and the panel below it belongs to that tab:

![Provider tabs with the MyMemory panel](wiki/img/settings-providers.png)

Every panel starts with two preferences: the **Enabled** checkbox, which lets the provider translate at all, and the **Priority** dropdown, which places it in the translation chain from `1` (tried first) to `10` (tried last). The label of the dropdown says that the priority is used only when the translation chain is enabled, because with the chain off the active provider translates every document. The status line above the fields reports what the provider still needs, for example `No account required`, `2 instance(s) configured`, `Endpoint: http://localhost:5000/translate`, `Token missing`, `Token configured`, or `Disabled`. The DeepL tab shows its token masked, its proxy URL, its formality, and its glossary:

![DeepL tab with the token, the proxy, the formality, and the glossary](wiki/img/settings-providers-deepl.png)

A field is saved as soon as you leave it. The provider tabs and the fields are GM-only, because the provider is a world setting. The window also shows the module version, the debug switch of the current client, and the issue tracker link.

Each panel links to the official documentation of the provider it shows, so you can read the rules of the engine before filling its fields:

| Provider       | Documentation                                                                    |
| -------------- | -------------------------------------------------------------------------------- |
| MyMemory       | [Usage limits](https://mymemory.translated.net/doc/usagelimits.php)              |
| Lingva         | [Instances and API](https://github.com/thedaviddelta/lingva-translate#instances) |
| LibreTranslate | [API reference](https://libretranslate.com/docs/)                                |
| DeepL          | [API documentation](https://developers.deepl.com/docs)                           |

### The translation chain

The **Translation chain** checkbox at the bottom of the window switches the module from one engine to a chain of engines. With the chain off, the active provider translates every document, as before. With the chain on, the enabled providers are tried in the order of their priority: when an engine has no key, has finished its monthly or daily quota, rejects its key, or cannot be reached, the next one translates the same request. The window lists the resulting order under the checkbox, so you can read the sequence before you translate anything:

![Translation chain enabled, with the resulting order of the enabled providers](wiki/img/settings-chain.png)

A failure that belongs to the configuration of a single engine stops the run instead of moving to the next provider: a DeepL glossary without a dictionary for the language pair of the translation reports its own error, because translating without the glossary would hide the mistake.

A provider that reported an exhausted quota, an exhausted daily limit, or a rejected key is not asked again for the rest of the run, so a long journal does not wait for the same failure on every page. The next translation starts from the first provider again. The chain keeps the markup safe by translating the text nodes when any engine of the chain accepts plain text only, and by cutting the requests at the smallest limit of the chain.

When every provider is disabled, the translate controls do nothing: the module opens a warning that names the missing configuration, instead of sending a request nobody can answer. The same warning covers a chain whose only enabled engine has no key yet. The window already shows that state before you press anything: every tab reports `Disabled`, and the chain section replaces the order with the warning:

![Every provider disabled, with the warning of the chain section](wiki/img/settings-chain-empty.png)

### Where the settings live

The thirty-one settings are registered in Foundry's own settings page, in the **Comprehend Languages** category. The provider settings are grouped at the end of the list, after the language and output options. The enabled state and the priority of a provider are managed in the tabs of the module window, so they stay out of this page:

![Module settings page](wiki/img/settings.png)

The settings are stored per world and keep the keys of the previous releases, so an existing world keeps its token and preferences after the upgrade.

| Setting                       | Stored key                | Default                                                  | Effect                                                                                                                                     |
| ----------------------------- | ------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Translation Provider          | `provider`                | `mymemory`                                               | Engine of the translation: `mymemory`, `lingva`, `libretranslate`, `deepl`, or `microsoft`.                                                |
| Source Language               | `source-language`         | `en`                                                     | Language of the original text, or `auto` where the provider detects it.                                                                    |
| Target Language               | `target-language`         | `DE`                                                     | Language of the translation, limited to the codes in `TARGET_LANGUAGE_CODES`.                                                              |
| Preserve HTML                 | `preserve-html`           | on                                                       | Keep the formatting, the document links, and the inline rolls. When off, the translated text replaces the whole content as plain text.     |
| Formality                     | `formality`               | `prefer_more`                                            | DeepL register, where the target language supports it.                                                                                     |
| Translate In Place            | `in-place`                | off                                                      | Replace the original text instead of creating a translated document.                                                                       |
| Separate Folder               | `separate-folder`         | off                                                      | Store translated documents in their own folder.                                                                                            |
| Translate Folder Name         | `translate-folder-name`   | off                                                      | Translate the name of the new folder instead of adding the language code.                                                                  |
| Translate Journal Name        | `translate-journal-name`  | off                                                      | Translate the names of journals, journal pages, and items instead of adding the language code.                                             |
| Link Redirect                 | `link-redirect`           | on                                                       | Open the translated copy of a linked document in the language of the rendered document, or in the target language, when the world has one. |
| MyMemory E-mail               | `mymemory-email`          | empty                                                    | Address sent to MyMemory to extend its free daily quota.                                                                                   |
| Lingva Instances              | `lingva-instances`        | `https://lingva.ml,https://translate.plausibility.cloud` | Base URLs tried in order until one answers.                                                                                                |
| LibreTranslate Endpoint       | `libretranslate-endpoint` | `http://localhost:5000/translate`                        | Full URL of the `/translate` endpoint.                                                                                                     |
| LibreTranslate Token          | `libretranslate-token`    | empty                                                    | API key of the LibreTranslate server, when it requires one.                                                                                |
| DeepL Token                   | `deepl-token`             | empty                                                    | Authentication key of the DeepL API account.                                                                                               |
| DeepL Proxy URL               | `deepl-proxy-url`         | empty                                                    | CORS proxy prefix for DeepL; empty means the proxy of this module.                                                                         |
| DeepL Glossary ID             | `deepl-glossary-id`       | empty                                                    | Glossary applied to the DeepL translation; empty means no glossary.                                                                        |
| Microsoft Translator Key      | `microsoft-token`         | empty                                                    | Subscription key of the Azure Translator resource.                                                                                         |
| Microsoft Translator Region   | `microsoft-region`        | empty                                                    | Region of the Azure resource; a regional or multi-service key needs it.                                                                    |
| Microsoft Translator Endpoint | `microsoft-proxy-url`     | empty                                                    | Endpoint prefix of the requests, such as a CORS proxy; empty calls Microsoft directly.                                                     |
| Translation Chain             | `provider-chain`          | off                                                      | Try every enabled provider in the order of its priority instead of the active one only.                                                    |
| MyMemory Enabled              | `mymemory-enabled`        | on                                                       | Let MyMemory translate, also inside the chain.                                                                                             |
| MyMemory Priority             | `mymemory-priority`       | `1`                                                      | Place of MyMemory in the chain, from `1` (first) to `10` (last).                                                                           |
| Lingva Enabled                | `lingva-enabled`          | on                                                       | Let Lingva translate, also inside the chain.                                                                                               |
| Lingva Priority               | `lingva-priority`         | `2`                                                      | Place of Lingva in the chain, from `1` (first) to `10` (last).                                                                             |
| LibreTranslate Enabled        | `libretranslate-enabled`  | on                                                       | Let LibreTranslate translate, also inside the chain.                                                                                       |
| LibreTranslate Priority       | `libretranslate-priority` | `3`                                                      | Place of LibreTranslate in the chain, from `1` (first) to `10` (last).                                                                     |
| DeepL Enabled                 | `deepl-enabled`           | on                                                       | Let DeepL translate, also inside the chain.                                                                                                |
| DeepL Priority                | `deepl-priority`          | `4`                                                      | Place of DeepL in the chain, from `1` (first) to `10` (last).                                                                              |
| Microsoft Translator Enabled  | `microsoft-enabled`       | on                                                       | Let Microsoft Translator translate, also inside the chain.                                                                                 |
| Microsoft Translator Priority | `microsoft-priority`      | `5`                                                      | Place of Microsoft Translator in the chain, from `1` (first) to `10` (last).                                                               |

The default target language stays `DE`, the default of the previous releases, so an existing world is not translated into another language after the upgrade. The default priorities follow the order of the provider list and the chain is off, so an existing world keeps translating with its active provider after the upgrade.

## The translation providers

Every provider implements the same `TranslationProvider` contract, so the rest of the module does not depend on the engine. They differ in what they need, in what they receive, and in how much text they accept in one request.

| Provider             | Needs                                 | Receives                               | Request limit    |
| -------------------- | ------------------------------------- | -------------------------------------- | ---------------- |
| MyMemory             | Nothing, or an e-mail address         | Text only                              | 450 characters   |
| Lingva               | A reachable public instance           | Text only                              | 1,000 characters |
| LibreTranslate       | Your endpoint, and its API key if any | The protected markup, in its HTML mode | 4,000 characters |
| DeepL                | An API token and a CORS proxy         | The protected markup, in its HTML mode | 4,000 characters |
| Microsoft Translator | An Azure key and its region           | The protected markup, in its HTML mode | 5,000 characters |

Besides `translate()`, the contract reports whether the engine is configured enough to receive a request (`isReady()`), and whether a failure of that engine hands the request to the next one (`shouldFallback()`). A quota, a daily limit, a rate limit, a rejected key, and an unreachable service fall back; a rejected glossary does not, because it belongs to the configuration of the run. `ChainProvider` applies that contract to the enabled providers and is the engine of the run when the chain is on.

A text longer than the limit is split on sentence and word boundaries, never inside a protected expression, and the pieces are translated one after the other with a short pause between the requests.

### MyMemory

The public endpoint `https://api.mymemory.translated.net/get` answers without an account. It receives the `q` text and a `langpair` of two-letter codes; when the source language is `auto`, the module sends `en`, because MyMemory does not detect the language. The optional **MyMemory E-mail** address travels as the `de` parameter and extends the free daily quota. A text longer than 450 characters is split, and the warning MyMemory returns when the daily quota is exhausted becomes a specific message instead of a broken translation.

### Lingva

Lingva is a front end for Google Translate. The module calls `/api/v1/<source>/<target>/<text>` on the first instance of **Lingva Instances** and moves to the next one when an instance does not answer within eight seconds, so a dead public instance does not stop the translation. Your own instance, or a proxy that exposes the Lingva API, can be listed before the public ones to keep the requests on your infrastructure. Lingva detects the source language, so `auto` works as it is. One request carries up to 1,000 characters.

### LibreTranslate

LibreTranslate runs on your own server, which is the only provider that can work without leaving your network. The module posts JSON to the endpoint in **LibreTranslate Endpoint**, with `format: html` and the API key of **LibreTranslate Token** when the server requires one. The setting is the full `/translate` URL, so it can also name a proxy in front of the server when the browser blocks the server directly. It receives the protected markup, so the tags and their attributes go through the native HTML mode of the server. One request carries up to 4,000 characters.

### DeepL

DeepL needs an API token and, because of its [CORS policy](#cors-and-proxies), a proxy that adds the missing header. The module sends the protected markup with `tag_handling=html`, the requested **Formality**, the glossary of **DeepL Glossary ID**, and the source and target language, and it retries a rate-limited request with an exponential backoff. An invalid token, an exhausted quota, an exceeded rate limit, and a glossary that does not cover the language pair each produce their own message. One request carries up to 4,000 characters.

A [DeepL glossary](https://developers.deepl.com/docs/customize/managing-glossaries) fixes the translation of names and terms, which keeps the vocabulary of a world consistent across its journals, items, and actors. Create the glossary in your DeepL account, copy its identifier, and paste it into **DeepL Glossary ID**; an empty value translates without a glossary. The glossary must contain a dictionary for the source and target language pair of the translation, because DeepL answers `400` when it has none, and the module reports that case instead of a generic failure. The glossary identifier is not a secret: it is a UUID, and the account that owns the token must own the glossary.

DeepL rewrites the sentences it receives, and it can move an inline tag: a `.secret` span can come back around a different part of the sentence. The hidden words stay under the same markup, but the markup is not byte-identical to the source. MyMemory and Lingva translate the text nodes only, so they keep the markup exactly.

### Microsoft Translator

Microsoft Translator is the translation service of Azure, so it needs a resource of your subscription: create a **Translator** resource in the Azure portal, copy one of its keys into **Microsoft Translator Key**, and copy its region into **Microsoft Translator Region** (`westeurope`, `eastus`, and so on). A regional or multi-service key is rejected without the region; a global key leaves the field empty. The free `F0` tier covers a monthly character quota, and the portal shows the usage of the resource.

The module posts the protected markup to `https://api.cognitive.microsofttranslator.com/translate?api-version=3.0` with the key in the `Ocp-Apim-Subscription-Key` header and `textType=html`, so the tags and their attributes go through the native HTML mode of the service. The stored language codes are the DeepL ones, so the client converts them: `DE` becomes `de`, and `ZH` becomes `zh-Hans`. One request carries up to 5,000 characters, well inside the 50,000 characters the service accepts, so a failed request costs a smaller part of a document.

An invalid key, an exhausted quota, and a rate-limited request each produce their own message, and a rate-limited request is retried with an exponential backoff. The service answers `403` both for a rejected key and for an exhausted quota, so the client reads the error code of the body: `403001` is the quota. **Microsoft Translator Endpoint** replaces the endpoint prefix with a proxy of your own, which is needed when the browser cannot call the service directly; an empty value calls Microsoft.

## Use the module

Open a journal entry, an item, or an actor. A **Translate** control appears in the sheet header for the GM.

![Example translation](wiki/img/example-translation.png)

The module keeps the HTML formatting of the source text. Depending on the settings, it either replaces the original text or creates a new document:

- a translated copy is named `<original name>_<LANG>`, where `<LANG>` is the two-letter target language code, so the copies of one language sort by the original name next to the document they translate;
- with **Translate Journal Name** enabled, the copy and its journal pages use the translated names instead;
- with **Separate Folder** enabled, the copy is stored in a folder named after the original folder and the language code, and the folder is created when it does not exist yet.

Journal pages are translated one at a time, with a short pause between the requests to stay inside the rate limits of the provider. Pages without text are copied unchanged, and a journal without any text reports that there is nothing to translate instead of creating an empty copy.

An actor is translated through the biography field of its game system: `system.details.biography.value` in D&D 5e and Pathfinder 2e, then `system.details.publicNotes`, `system.biography`, and `system.description.value` in the other systems. The first field that carries text is the one translated, so an imported NPC is translated without any configuration; an actor without a biography reports that there is nothing to translate.

### What the translation keeps

Before a request, every Foundry expression is replaced by a neutral placeholder and restored afterwards, so a translator cannot rewrite it:

- document links such as `@UUID[Compendium.dnd5e.monsters.Actor.xyz]{Goblin}`, `@Compendium[...]{...}`, and the legacy `@Actor[...]`/`@Item[...]` forms, including their identifiers;
- inline rolls and chat commands such as `[[/r 2d6+3 # danni]]` and `[[1d20]]`.

With **Preserve HTML** enabled, MyMemory and Lingva receive only the text nodes of the content: the tags, the Foundry classes (`secret`, `content-link`, `inline-roll`), and the `data-*` attributes are never sent. The text inside `script`, `style`, `code`, `pre`, `.inline-roll`, and `[data-formula]` elements is skipped, and the spaces around an inline tag are kept, because the Foundry editor relies on them. LibreTranslate and DeepL receive the protected markup with their native HTML mode. A paragraph longer than the request limit of the provider is translated through its text nodes, so cutting it cannot break a tag.

### Links to a translated document

The links of a document are written for the original text, and the module never rewrites the stored content. When the world has a translation of a linked document for the language of the rendered document, the module points the rendered link to the copy instead, so the table of contents of an imported adventure opens the translated chapters. The **Link Redirect** setting, on by default, switches that behaviour off.

- a link to a journal entry opens the translated entry, a link to a journal page opens the translated page, and a link to an item or an actor opens the translated document;
- the original document and its HTML are never changed, so removing the module leaves every link on the original;
- a translation created later is picked up at the next render, without any further step;
- a translated copy keeps the language it was translated into, so the links of `pippo_en` open the English copies even when the target language of the world is another one, and a document that is not a copy uses the target language;
- changing **Target Language** switches the links of the documents that are not copies to the copy of the new language, and a language without a copy leaves the link on the original;
- a deleted copy is forgotten, and its links fall back to the original.

The record of the translations is the `translation-map` world setting, which has no field in the settings page: it is not a preference but the list of the copies the world owns, and it is written when a translation is created from this version on. The copies of an older release are not in that list, so translate the document again to link its copy. The label of a redirected link keeps the text of the original document, and dragging the link copies the UUID of the original.

### Hotkey translation of selected text

Select any text in a journal entry, an item description, or the chat, then press `Alt+T`. A dialog opens with the translation. The keybinding is configurable in Foundry's **Configure Controls** page. These translations are not persisted: closing the dialog discards them.

## CORS and proxies

A browser accepts a translation response only when it carries an `Access-Control-Allow-Origin` header. DeepL does not send that header to browser clients, so the module never calls `https://api-free.deepl.com/v2/translate` directly. The Microsoft documentation does not state the CORS behaviour of the Translator endpoint, so the module lets you route it through a proxy of your own. MyMemory, Lingva, and LibreTranslate answer with the header, and Lingva and LibreTranslate let you move the request to an instance or a server you control:

| Provider             | CORS header        | Routing of the request                                                                                                                                       |
| -------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| MyMemory             | Sent by the API    | Fixed endpoint `https://api.mymemory.translated.net/get`, with no override in the module                                                                     |
| Lingva               | Sent by instances  | **Lingva Instances**: your own instance, or a proxy that exposes the Lingva API, listed before the public ones                                               |
| LibreTranslate       | Sent by the server | **LibreTranslate Endpoint**: your server, or a proxy in front of it                                                                                          |
| DeepL                | Not sent           | **DeepL Proxy URL**: empty keeps the proxy of this module, `https://deepl-api-proxy.stbaf.de/v2/translate?`                                                  |
| Microsoft Translator | Not documented     | **Microsoft Translator Endpoint**: empty calls `https://api.cognitive.microsofttranslator.com/translate`; set a proxy of your own when the browser blocks it |

A request the browser blocks never reaches the provider: `fetch` rejects with `Failed to fetch`, without a status and without a response body. `network.ts` reports that rejection as an unreachable provider, so the dialog asks you to check the endpoint or the instances instead of claiming an unknown failure, and the browser console keeps the original cause. The same message covers an offline machine, a proxy that is down, a LibreTranslate server that is not running, and a firewall or an extension that blocks the request. The CORS behaviour of MyMemory, Lingva, and LibreTranslate is not part of the automated checks; see [verification](wiki/verification.md).

### DeepL proxy

Your API key, the text you request to be translated, the glossary identifier, and the response pass through the proxy of DeepL. Set **DeepL Proxy URL** to route the requests through a proxy you trust; an empty value keeps the proxy of this module, and a proxy of your own must forward the `glossary_id` parameter, or the translation runs without the glossary.

### Microsoft Translator endpoint

A proxy in front of Microsoft Translator receives the Azure key, the region, the text you request to be translated, and the response. Set **Microsoft Translator Endpoint** to the full URL of the proxy, which must forward the `api-version`, `to`, `from`, and `textType` parameters and the `Ocp-Apim-Subscription-Key` and `Ocp-Apim-Subscription-Region` headers; an empty value calls `https://api.cognitive.microsofttranslator.com/translate` directly.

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

`lang/en.json` is the source language of the module. The shipped files keep the same keys in German, Spanish, French, Italian, Japanese, and Brazilian Portuguese, and `src/module.json` declares each one so Foundry offers it in its language dropdown. Foundry falls back to English for a key that a translation does not provide. The build replaces the `__MODULE_ID__` root of every file with the module id, so a translation never names the module directly.

## Module API

Macros and other modules reach the API at `game.modules.get("comprehend-languages").api` after Foundry's `init` hook.

```js
const api = game.modules.get("comprehend-languages").api;
await api.whenReady;
await api.openSettings();

// The GM can translate a document by UUID, without opening its sheet.
const outcome = await api.translate("JournalEntry.abc123", { inPlace: true });
```

`ModuleApi` exposes `id`, `title`, `version`, `ready`, `status`, `error`, `whenReady`, `open()`, `openSettings()`, `getStatus()`, `translate()`, `translateText()`, and the canonical `socket` service. See the [API reference](wiki/api/api.md) and [runtime behavior](wiki/runtime.md).

## Testing and quality

`npm test` runs the behavioral suites with Node's built-in test runner. They cover the module lifecycle and settings registration, the native socket service and its compatibility adapter, the release tooling, the DeepL request handling, the Microsoft Translator request handling, the five provider engines, the Foundry placeholders, the chunker, the translation pipeline, the translation error mapping, the record of the translated copies, and the link redirect.

`npm run check` runs the full gate: typecheck, lint, formatting, declaration generation, TypeDoc, tests, production build, and the distribution checks. Build-time checks do not replace a Foundry runtime check: test the module in a clean v14 world with the provider you actually use before publishing.

The runtime check runs in the private Foundry laboratory, which owns its scenarios: they live in its `scenarios/modules/comprehend-languages/` directory rather than in this repository, because the runner validates each scenario against the module and the system it belongs to. Install the build with `lab.py prepare --module-dist dist/comprehend-languages`, then run from the laboratory root:

```sh
npm run smoke -- dnd5e --module comprehend-languages --scenario modules/comprehend-languages/dnd5e/comprehend_languages --enable
npm run smoke -- dnd5e --module comprehend-languages --scenario modules/comprehend-languages/common/comprehend_languages_providers --enable
```

`comprehend_languages` verifies the API contract, the settings, the keybinding, the sheet control, the token dialog, and the "nothing to translate" notice, and it exercises the translation pipeline with a stubbed DeepL endpoint when the world has no token. `comprehend_languages_providers` stubs every provider and checks what each engine receives (including the DeepL glossary), the chunking, the provider tabs of the settings window, and the order of the translation chain. The [verification record](wiki/verification.md#local-laboratory-run-on-foundry-14371) lists the results, the live DeepL run, and the remaining gaps.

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
