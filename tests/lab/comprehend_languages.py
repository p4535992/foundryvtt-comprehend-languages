"""Verify Comprehend Languages in a real Foundry 14 world.

The scenario needs a Gamemaster session in a world where the module is active.
It checks the API contract, the world settings, the localization, the Alt+T
keybinding, the translate control of journal, item, and actor sheets, the
DeepL-token dialog, and the "nothing to translate" guard. Foundry 14.371 renders
the `getHeaderControlsApplicationV2` entries in the toggle-controls menu of the
sheet, so the scenario opens that menu and presses the "Translate" entry. It
then runs one in-place and one copy translation for a journal and for an actor,
and deletes the translated documents: with a stored DeepL token it calls the real
service, without a token it stubs the DeepL endpoint in the page so the module
pipeline is still exercised. Only DeepL requires a token, so the dialog checks
select that provider and the world provider is restored afterwards.

Run it from the laboratory root with the module prepared:

    npm run smoke -- dnd5e --module comprehend-languages \
        --scenario <path>/tests/lab/comprehend_languages.py --enable
"""

import json
import time

MODULE = "comprehend-languages"
READY = "globalThis.game?.ready && game.modules.get('{}')?.api?.ready".format(MODULE)
# Foundry 14.371 renders the getHeaderControlsApplicationV2 entries in the toggle-controls menu.
TOGGLE = 'button[data-action="toggleControls"]'
MENU_ITEM = "#context-menu .context-item"
TOKEN_TITLE = "DeepL Token missing"
ERROR_TITLE = "Error during translation"
NOTHING = "Nothing to translate"
SOURCE_TEXT = "<p>The dragon guards the treasure.</p>"
SOURCE_BIOGRAPHY = "<p>The goblin ambushes the caravan.</p>"

EXPECTED_SETTINGS = {
    "provider": ("world", "mymemory", "String"),
    "source-language": ("world", "en", "String"),
    "target-language": ("world", "DE", "String"),
    "preserve-html": ("world", True, "Boolean"),
    "formality": ("world", "prefer_more", "String"),
    "in-place": ("world", False, "Boolean"),
    "separate-folder": ("world", False, "Boolean"),
    "translate-folder-name": ("world", False, "Boolean"),
    "translate-journal-name": ("world", False, "Boolean"),
    "mymemory-email": ("world", "", "String"),
    "lingva-instances": ("world", "https://lingva.ml,https://translate.plausibility.cloud", "String"),
    "libretranslate-endpoint": ("world", "http://localhost:5000/translate", "String"),
    "libretranslate-token": ("world", "", "String"),
    "deepl-token": ("world", "", "String"),
    "deepl-proxy-url": ("world", "", "String"),
    "deepl-glossary-id": ("world", "", "String"),
}

CONTRACT = """() => {
  const module = game.modules.get('comprehend-languages');
  const settings = {};
  for (const key of %s) {
    const registered = game.settings.settings.get(`comprehend-languages.${key}`);
    settings[key] = registered ? {
      scope: registered.scope,
      type: registered.type?.name ?? null,
      default: registered.default,
      value: game.settings.get('comprehend-languages', key),
      label: game.i18n.localize(registered.name),
      hint: game.i18n.localize(registered.hint),
    } : null;
  }
  const action = game.keybindings.actions.get('comprehend-languages.translate-highlighted-text');
  const bindings = action ? game.keybindings.get('comprehend-languages', 'translate-highlighted-text') : [];
  return {
    status: module.api.getStatus(),
    version: module.version,
    title: module.title,
    settings,
    keybinding: {
      registered: Boolean(action),
      name: action ? game.i18n.localize(action.name) : null,
      bindings: bindings.map(binding => ({key: binding.key, modifiers: [...(binding.modifiers ?? [])]})),
    },
    labels: {
      headerControl: game.i18n.localize('comprehend-languages.Translation.HeaderControl.Label'),
      tokenMissing: game.i18n.localize('comprehend-languages.Translation.Dialogs.TokenMissing.Title'),
      nothing: game.i18n.localize('comprehend-languages.Translation.Notifications.NothingToTranslate'),
    },
  };
}""" % json.dumps(list(EXPECTED_SETTINGS))

CREATE_JOURNAL = """async ({name, content}) => {
  const entry = await JournalEntry.create({name, pages: [{name: 'Page', type: 'text', text: {content, format: 1}}]});
  await entry.sheet.render({force: true});
  return {id: entry.id, appId: entry.sheet.id, name: entry.name,
          pageName: entry.pages.contents[0]?.name ?? null};
}"""

CREATE_ITEM = """async ({name, description}) => {
  const item = await Item.create({name, type: 'loot', system: {description: {value: description}}});
  await item.sheet.render({force: true});
  return {id: item.id, appId: item.sheet.id, name: item.name};
}"""

CREATE_ACTOR = """async ({name, biography}) => {
  const actor = await Actor.create({name, type: 'npc', system: {details: {biography: {value: biography}}}});
  await actor.sheet.render({force: true});
  return {id: actor.id, appId: actor.sheet.id, name: actor.name};
}"""

READ_ACTOR = """id => {
  const actor = game.actors.get(id);
  if (!actor) return null;
  return {name: actor.name, biography: actor.system?.details?.biography?.value ?? ''};
}"""

READ_MENU = """() => [...document.querySelectorAll('#context-menu .context-item')].map((item, index) => ({
  index,
  label: item.querySelector('span')?.textContent?.trim() ?? null,
  icon: item.querySelector('i')?.className ?? null,
}))"""

READ_DIALOG = """title => {
  const dialogs = [...document.querySelectorAll('dialog')].filter(dialog => dialog.open);
  const dialog = dialogs.find(entry => (entry.querySelector('.window-title')?.textContent ?? '').includes(title));
  if (!dialog) return null;
  return {
    id: dialog.id,
    title: dialog.querySelector('.window-title')?.textContent?.trim() ?? null,
    content: (dialog.querySelector('.window-content')?.textContent ?? '').replace(/\\s+/g, ' ').trim(),
    buttons: [...dialog.querySelectorAll('button')].map(button => ({
      action: button.dataset.action ?? null,
      label: button.textContent?.trim() ?? null,
    })),
  };
}"""

WAIT_DIALOG = """title => [...document.querySelectorAll('dialog')].some(dialog => dialog.open
  && (dialog.querySelector('.window-title')?.textContent ?? '').includes(title))"""

STUB_DEEPL = """() => {
  globalThis.__clRequests = [];
  const original = window.fetch;
  globalThis.__clFetch = original;
  window.fetch = async (input, init) => {
    const url = new URL(String(input));
    if (!url.href.startsWith('https://deepl-api-proxy.stbaf.de/')) return original(input, init);
    const text = url.searchParams.get('text') ?? '';
    globalThis.__clRequests.push({
      target: url.searchParams.get('target_lang'),
      source: url.searchParams.get('source_lang'),
      tags: url.searchParams.get('tag_handling'),
      formality: url.searchParams.get('formality'),
      authorization: init?.headers?.Authorization ?? null,
      text,
    });
    const translated = text
      .split(/(<[^>]*>)/)
      .map(part => (part.startsWith('<') || !part.trim() ? part : `DE ${part.trim()}`))
      .join('');
    return new Response(JSON.stringify({translations: [{text: translated}]}), {
      status: 200,
      headers: {'Content-Type': 'application/json'},
    });
  };
}"""

RESTORE_DEEPL = """() => {
  if (globalThis.__clFetch) window.fetch = globalThis.__clFetch;
  delete globalThis.__clFetch;
}"""

READ_REQUESTS = "() => globalThis.__clRequests ?? []"


def expect(condition, message):
    """Fail the scenario with a readable message."""
    if not condition:
        raise RuntimeError(message)


def collect_notices(page):
    """Record the information notifications without hiding them."""
    page.evaluate("""() => {
      globalThis.__clNotices = [];
      if (globalThis.__clNoticeHook) return;
      const original = ui.notifications.info;
      ui.notifications.info = function (message, options) {
        globalThis.__clNotices.push(String(message));
        return original.call(this, message, options);
      };
      globalThis.__clNoticeHook = original;
    }""")


def read_notices(page):
    """Read the recorded notifications."""
    return page.evaluate("() => globalThis.__clNotices ?? []")


def clear_notices(page):
    """Forget the recorded notifications."""
    page.evaluate("() => { globalThis.__clNotices = []; }")


def remove_leftovers(page):
    """Delete the documents a previous failed run may have left behind."""
    page.evaluate("""async () => {
      const marker = 'Comprehend Languages ';
      for (const entry of game.journal.filter(entry => entry.name.includes(marker))) await entry.delete();
      for (const item of game.items.filter(item => item.name.includes(marker))) await item.delete();
      for (const actor of game.actors.filter(actor => actor.name.includes(marker))) await actor.delete();
    }""")


def wait_for_dialog(page, title):
    """Wait for an open dialog whose title contains the given text."""
    page.wait_for_function(WAIT_DIALOG, arg=title, timeout=20000)
    dialog = page.evaluate(READ_DIALOG, title)
    expect(dialog, "The dialog {} is not readable".format(title))
    return dialog


def close_dialog(page, dialog):
    """Close an open dialog through its own close button."""
    page.click("#{} [data-action='close']".format(dialog["id"]))
    page.wait_for_function("id => !document.querySelector('#' + CSS.escape(id))?.open",
                           arg=dialog["id"], timeout=10000)


def open_sheet(page, creator, payload):
    """Create a document, open its sheet and return the identifiers."""
    created = page.evaluate(creator, payload)
    page.wait_for_selector("#{}".format(created["appId"]), timeout=20000)
    return created


def close_sheet(page, app_id):
    """Close a sheet without failing the scenario when it is already closed."""
    page.evaluate("""async appId => {
      const application = foundry.applications.instances.get(appId);
      if (application?.rendered) await application.close();
    }""", app_id)


def close_menu(page):
    """Close the toggle-controls menu when it is still open."""
    page.evaluate("() => ui.context?.close()")


def close_error_dialog(page):
    """Close the translation error dialog when it is open."""
    dialog = page.evaluate(READ_DIALOG, ERROR_TITLE)
    if dialog:
        close_dialog(page, dialog)


def press_translate(page, app_id, label):
    """Open the toggle-controls menu and press the translate entry."""
    # A permanent notification of another module sits over the sheet header and
    # intercepts the click, so the notifications are cleared before pressing.
    page.evaluate("() => ui.notifications?.clear()")
    page.evaluate("appId => foundry.applications.instances.get(appId)?.bringToFront()", app_id)
    page.click("#{} {}".format(app_id, TOGGLE))
    page.wait_for_selector(MENU_ITEM, timeout=15000)
    entries = page.evaluate(READ_MENU)
    matching = [entry for entry in entries if entry["label"] == "Translate"]
    expect(matching, "The translate control is missing from the {} menu: {}".format(label, entries))
    control = matching[0]
    expect("fa-language" in (control["icon"] or ""),
           "The translate control icon is {}".format(control["icon"]))
    page.click("{} >> nth={}".format(MENU_ITEM, control["index"]))
    return {"entries": entries, "control": control}


def read_translation(page, entry_id):
    """Read the current name and text of a journal entry."""
    return page.evaluate("""id => {
      const entry = game.journal.get(id);
      if (!entry) return null;
      return {
        name: entry.name,
        pages: entry.pages.contents.map(page => ({name: page.name, content: page.text?.content ?? ''})),
      };
    }""", entry_id)


def write_setting(page, key, value):
    """Write a world setting of the module."""
    page.evaluate("""async ({key, value}) => {
      await game.settings.set('comprehend-languages', key, value);
    }""", {"key": key, "value": value})

def check_contract(page, context):
    """Check the API, the world settings, the localization and the keybinding."""
    contract = page.evaluate(CONTRACT)
    status = contract["status"]
    expect(status["id"] == MODULE, "The API reports the id {}".format(status["id"]))
    expect(status["ready"] is True and status["status"] == "ready",
           "The API is not ready: {}".format(status))
    expect(status["version"] == context["module"]["version"],
           "The API reports {} instead of {}".format(status["version"], context["module"]["version"]))
    expect(contract["version"] == context["module"]["version"],
           "The manifest reports {} instead of {}".format(contract["version"], context["module"]["version"]))
    expect(contract["title"] == "Comprehend Languages",
           "The manifest title is {}".format(contract["title"]))

    for key, (scope, default, kind) in EXPECTED_SETTINGS.items():
        registered = contract["settings"][key]
        expect(registered, "The setting {} is not registered".format(key))
        expect(registered["scope"] == scope,
               "The setting {} has scope {}".format(key, registered["scope"]))
        expect(registered["type"] == kind,
               "The setting {} has type {}".format(key, registered["type"]))
        expect(registered["default"] == default,
               "The setting {} defaults to {}".format(key, registered["default"]))
        expect(registered["label"] and not registered["label"].startswith(MODULE),
               "The setting {} has no localized label: {}".format(key, registered["label"]))
        expect(registered["hint"] and not registered["hint"].startswith(MODULE),
               "The setting {} has no localized hint: {}".format(key, registered["hint"]))

    labels = contract["labels"]
    expect(labels["headerControl"] == "Translate",
           "The header control label is {}".format(labels["headerControl"]))
    expect(labels["tokenMissing"] == TOKEN_TITLE,
           "The token dialog title is {}".format(labels["tokenMissing"]))
    expect(labels["nothing"].startswith("[Comprehend Languages]"),
           "The nothing-to-translate notice is {}".format(labels["nothing"]))

    keybinding = contract["keybinding"]
    expect(keybinding["registered"], "The selection keybinding is not registered")
    expect(keybinding["name"] == "Translate highlighted text",
           "The keybinding name is {}".format(keybinding["name"]))
    expect(keybinding["bindings"] == [{"key": "KeyT", "modifiers": ["Alt"]}],
           "The keybinding defaults to {}".format(keybinding["bindings"]))
    return contract


def check_token_dialog(page, app_id, label):
    """Press the control of a document with text and close the token dialog."""
    pressed = press_translate(page, app_id, label)
    dialog = wait_for_dialog(page, TOKEN_TITLE)
    expect("No DeepL token found" in dialog["content"],
           "The token dialog says {}".format(dialog["content"]))
    expect(any(button["label"] == "OK" for button in dialog["buttons"]),
           "The token dialog has no close button: {}".format(dialog["buttons"]))
    close_dialog(page, dialog)
    close_menu(page)
    return pressed


def check_nothing_to_translate(page, app_id, label):
    """Press the control of a document without text and read the notice."""
    clear_notices(page)
    pressed = press_translate(page, app_id, label)
    page.wait_for_function("""expected => (globalThis.__clNotices ?? []).some(
      message => message.includes(expected))""", arg=NOTHING, timeout=20000)
    notices = read_notices(page)
    expect(page.evaluate(READ_DIALOG, TOKEN_TITLE) is None,
           "The {} sheet opened a dialog for a document without text".format(label))
    close_menu(page)
    return {"entries": pressed["entries"], "notices": notices}

def translate_in_place(page, entry):
    """Translate a journal entry in place with the stored DeepL token."""
    write_setting(page, "in-place", True)
    try:
        press_translate(page, entry["appId"], "journal entry")
        deadline = time.time() + 180
        while time.time() < deadline:
            error = page.evaluate(READ_DIALOG, ERROR_TITLE)
            expect(not error, "DeepL reported an error: {}".format(error and error["content"]))
            translated = read_translation(page, entry["id"])
            content = translated["pages"][0]["content"] if translated else ""
            if content != SOURCE_TEXT:
                expect(content, "The in-place translation emptied the page")
                return {"name": translated["name"], "pages": translated["pages"]}
            page.wait_for_timeout(1000)
        raise RuntimeError("The in-place translation did not finish in time")
    finally:
        close_error_dialog(page)
        close_menu(page)
        write_setting(page, "in-place", False)


def translate_actor_in_place(page, actor):
    """Translate an actor biography in place with the stored DeepL token."""
    write_setting(page, "in-place", True)
    try:
        press_translate(page, actor["appId"], "actor")
        deadline = time.time() + 180
        while time.time() < deadline:
            error = page.evaluate(READ_DIALOG, ERROR_TITLE)
            expect(not error, "DeepL reported an error: {}".format(error and error["content"]))
            translated = page.evaluate(READ_ACTOR, actor["id"])
            biography = translated["biography"] if translated else ""
            if biography != SOURCE_BIOGRAPHY:
                expect(biography, "The in-place translation emptied the biography")
                return {"name": translated["name"], "biography": biography}
            page.wait_for_timeout(1000)
        raise RuntimeError("The actor translation did not finish in time")
    finally:
        close_error_dialog(page)
        close_menu(page)
        write_setting(page, "in-place", False)


def translate_copy(page, entry, target_language):
    """Translate a journal entry into a new journal with translated names."""
    write_setting(page, "in-place", False)
    write_setting(page, "translate-journal-name", True)
    try:
        before = page.evaluate("() => game.journal.contents.map(entry => entry.id)")
        press_translate(page, entry["appId"], "journal entry")
        deadline = time.time() + 240
        while time.time() < deadline:
            error = page.evaluate(READ_DIALOG, ERROR_TITLE)
            expect(not error, "DeepL reported an error: {}".format(error and error["content"]))
            after = page.evaluate("() => game.journal.contents.map(entry => entry.id)")
            created = [entry_id for entry_id in after if entry_id not in before]
            if created:
                copy = read_translation(page, created[0])
                expect(copy["name"] != entry["name"],
                       "The copy kept the original name {}".format(copy["name"]))
                expect(not copy["name"].startswith("{}_".format(target_language)),
                       "The copy kept the language prefix: {}".format(copy["name"]))
                expect(copy["pages"][0]["name"] != entry["pageName"],
                       "The page name was not translated: {}".format(copy["pages"][0]["name"]))
                expect(copy["pages"][0]["content"] != SOURCE_TEXT,
                       "The copy kept the source text: {}".format(copy["pages"][0]["content"]))
                return {"id": created[0], "name": copy["name"], "pages": copy["pages"]}
            page.wait_for_timeout(1000)
        raise RuntimeError("The copy translation did not finish in time")
    finally:
        close_error_dialog(page)
        close_menu(page)
        write_setting(page, "translate-journal-name", False)


def translate_actor_copy(page, actor, target_language):
    """Translate an actor into a new actor with a translated name."""
    write_setting(page, "in-place", False)
    write_setting(page, "translate-journal-name", True)
    try:
        before = page.evaluate("() => game.actors.contents.map(entry => entry.id)")
        press_translate(page, actor["appId"], "actor")
        deadline = time.time() + 240
        while time.time() < deadline:
            error = page.evaluate(READ_DIALOG, ERROR_TITLE)
            expect(not error, "DeepL reported an error: {}".format(error and error["content"]))
            after = page.evaluate("() => game.actors.contents.map(entry => entry.id)")
            created = [actor_id for actor_id in after if actor_id not in before]
            if created:
                copy = page.evaluate(READ_ACTOR, created[0])
                expect(copy["name"] != actor["name"],
                       "The actor copy kept the original name {}".format(copy["name"]))
                expect(not copy["name"].startswith("{}_".format(target_language)),
                       "The actor copy kept the language prefix: {}".format(copy["name"]))
                expect(copy["biography"] != SOURCE_BIOGRAPHY,
                       "The actor copy kept the source biography: {}".format(copy["biography"]))
                return {"id": created[0], "name": copy["name"], "biography": copy["biography"]}
            page.wait_for_timeout(1000)
        raise RuntimeError("The actor copy translation did not finish in time")
    finally:
        close_error_dialog(page)
        close_menu(page)
        write_setting(page, "translate-journal-name", False)


def run(page, context):
    """Check the translation feature on a real world and clean up afterwards."""
    if context["module"]["id"] != MODULE:
        raise RuntimeError("This scenario requires {}, got {}".format(MODULE, context["module"]["id"]))
    page.wait_for_function(READY, timeout=90000)
    collect_notices(page)
    remove_leftovers(page)

    contract = check_contract(page, context)
    target_language = contract["settings"]["target-language"]["value"]
    token = contract["settings"]["deepl-token"]["value"]
    previous_provider = contract["settings"]["provider"]["value"]
    journals = []
    items = []
    actors = []
    sheets = []
    result = {"contract": contract, "targetLanguage": target_language, "tokenConfigured": bool(token)}

    try:
        # Only DeepL requires a token, so the dialog checks run with that provider.
        write_setting(page, "provider", "deepl")
        write_setting(page, "deepl-token", "")
        try:
            source = open_sheet(page, CREATE_JOURNAL,
                                {"name": "Comprehend Languages smoke", "content": SOURCE_TEXT})
            journals.append(source["id"])
            sheets.append(source["appId"])
            result["journalControl"] = check_token_dialog(page, source["appId"], "journal entry")

            empty = open_sheet(page, CREATE_JOURNAL,
                               {"name": "Comprehend Languages empty", "content": "<p></p>"})
            journals.append(empty["id"])
            before_journals = page.evaluate("() => game.journal.size")
            result["journalWithoutText"] = check_nothing_to_translate(page, empty["appId"], "journal entry")
            expect(page.evaluate("() => game.journal.size") == before_journals,
                   "The journal without text created a copy")
            close_sheet(page, empty["appId"])

            item = open_sheet(page, CREATE_ITEM,
                              {"name": "Comprehend Languages item", "description": "<p>A rusty sword.</p>"})
            items.append(item["id"])
            result["itemControl"] = check_token_dialog(page, item["appId"], "item")
            close_sheet(page, item["appId"])

            blank = open_sheet(page, CREATE_ITEM, {"name": "Comprehend Languages blank item", "description": ""})
            items.append(blank["id"])
            result["itemWithoutDescription"] = check_nothing_to_translate(page, blank["appId"], "item")
            close_sheet(page, blank["appId"])

            actor = open_sheet(page, CREATE_ACTOR,
                               {"name": "Comprehend Languages actor", "biography": SOURCE_BIOGRAPHY})
            actors.append(actor["id"])
            sheets.append(actor["appId"])
            result["actorControl"] = check_token_dialog(page, actor["appId"], "actor")

            blank_actor = open_sheet(page, CREATE_ACTOR,
                                     {"name": "Comprehend Languages blank actor", "biography": ""})
            actors.append(blank_actor["id"])
            before_actors = page.evaluate("() => game.actors.size")
            result["actorWithoutBiography"] = check_nothing_to_translate(page, blank_actor["appId"], "actor")
            expect(page.evaluate("() => game.actors.size") == before_actors,
                   "The actor without biography created a copy")
            close_sheet(page, blank_actor["appId"])
        finally:
            write_setting(page, "provider", previous_provider)

        if token:
            write_setting(page, "provider", "deepl")
            try:
                result["inPlace"] = translate_in_place(page, source)
                result["copy"] = translate_copy(page, source, target_language)
                journals.append(result["copy"]["id"])
                result["actorCopy"] = translate_actor_copy(page, actor, target_language)
                actors.append(result["actorCopy"]["id"])
                result["actorInPlace"] = translate_actor_in_place(page, actor)
            finally:
                write_setting(page, "provider", previous_provider)
        else:
            page.evaluate(STUB_DEEPL)
            write_setting(page, "provider", "deepl")
            write_setting(page, "deepl-token", "smoke-test-token")
            try:
                result["stubbedInPlace"] = translate_in_place(page, source)
                result["stubbedCopy"] = translate_copy(page, source, target_language)
                journals.append(result["stubbedCopy"]["id"])
                result["stubbedActorCopy"] = translate_actor_copy(page, actor, target_language)
                actors.append(result["stubbedActorCopy"]["id"])
                expect("<p>" in result["stubbedActorCopy"]["biography"],
                       "The actor copy lost its markup: {}".format(result["stubbedActorCopy"]["biography"]))
                result["stubbedActorInPlace"] = translate_actor_in_place(page, actor)
                expect("<p>" in result["stubbedActorInPlace"]["biography"],
                       "The actor biography lost its markup: {}".format(result["stubbedActorInPlace"]["biography"]))
                requests = page.evaluate(READ_REQUESTS)
                expect(len(requests) == 7, "The stub received {} requests: {}".format(len(requests), requests))
                html_requests = [request for request in requests if request["tags"] == "html"]
                expect(len(html_requests) == 4,
                       "The stub received {} HTML requests: {}".format(len(html_requests), requests))
                for request in requests:
                    expect(request["target"] == target_language,
                           "The request targets {}".format(request["target"]))
                    expect(request["source"] == "EN", "The request sources {}".format(request["source"]))
                    expect(request["tags"] in ("html", None),
                           "The request handles {}".format(request["tags"]))
                    expect(request["formality"] == "prefer_more",
                           "The request asks for {}".format(request["formality"]))
                    expect(request["authorization"] == "DeepL-Auth-Key smoke-test-token",
                           "The request authorizes with {}".format(request["authorization"]))
                result["deeplRequests"] = requests
                result["translation"] = "stubbed DeepL endpoint: the world has no real token"
            finally:
                write_setting(page, "deepl-token", "")
                write_setting(page, "provider", previous_provider)
                page.evaluate(RESTORE_DEEPL)
    finally:
        for app_id in sheets:
            close_sheet(page, app_id)
        page.evaluate("""async ({journals, items, actors}) => {
          for (const id of journals) await game.journal.get(id)?.delete();
          for (const id of items) await game.items.get(id)?.delete();
          for (const id of actors) await game.actors.get(id)?.delete();
          if (globalThis.__clNoticeHook) {
            ui.notifications.info = globalThis.__clNoticeHook;
            delete globalThis.__clNoticeHook;
          }
        }""", {"journals": journals, "items": items, "actors": actors})

    return result
