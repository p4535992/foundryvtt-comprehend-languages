"""Verify the four translation providers in a real Foundry 14 world.

The scenario needs a Gamemaster session in a world where the module is active.
It stubs the endpoint of every provider in the page, so no account and no
network access are needed, and it checks what each provider receives and what
the module writes back:

- MyMemory and Lingva receive the text nodes only: no tag, no Foundry class, and
  no `data-*` attribute leaves the browser, and the spaces around an inline tag
  are kept.
- LibreTranslate and DeepL receive the protected markup with their native HTML
  mode.
- `@UUID[...]{...}`, `@Actor[...]`, and `[[/r ...]]` reach the provider as
  placeholders and come back unchanged.
- A paragraph longer than the request limit of MyMemory is split into several
  requests that never break a placeholder.
- The module settings window shows one provider at a time: the pressed button
  selects the engine and the panel below shows only the settings of that engine,
  with a link to its official documentation.

Every setting is restored and every created document is deleted at the end.

Run it from the laboratory root with the module prepared:

    npm run smoke -- dnd5e --module comprehend-languages \\
        --scenario <path>/tests/lab/comprehend_languages_providers.py --enable
"""

import time

MODULE = "comprehend-languages"
READY = "globalThis.game?.ready && game.modules.get('{}')?.api?.ready".format(MODULE)
# Foundry 14.371 renders the getHeaderControlsApplicationV2 entries in the toggle-controls menu.
TOGGLE = 'button[data-action="toggleControls"]'
MENU_ITEM = "#context-menu .context-item"
ERROR_TITLE = "Error during translation"
SETTINGS_ID = "{}-settings".format(MODULE)
MARKER = "Comprehend Languages providers "

SOURCE = (
    '<p>Attack the <strong>goblin</strong> with @UUID[Actor.abc123]{Goblin} '
    "and roll [[/r 2d6+3 # danni]].</p>"
    '<p><span class="secret">Hidden note</span> and <a class="content-link" data-uuid="Actor.def">link</a>.</p>'
)
LONG_TEXT = "<p>{}</p>".format(" ".join(["The dragon guards the treasure of the ancient keep."] * 24))

# Glossary the DeepL requests must carry, and the one the panel must show.
GLOSSARY_ID = "def3a26b-3e84-45b3-84ae-0c0aaf3525f7"

# Provider, the settings it needs, and whether it receives HTML.
PROVIDERS = [
    ("mymemory", {}, False),
    ("lingva", {"lingva-instances": "https://lingva.ml"}, False),
    ("libretranslate", {"libretranslate-endpoint": "http://localhost:5000/translate"}, True),
    ("deepl", {"deepl-token": "smoke-test-token", "deepl-glossary-id": GLOSSARY_ID}, True),
]

# Settings the module window shows for each provider, in the order of the panel.
PROVIDER_FIELDS = {
    "mymemory": ["mymemory-email"],
    "lingva": ["lingva-instances"],
    "libretranslate": ["libretranslate-endpoint", "libretranslate-token"],
    "deepl": ["deepl-token", "deepl-proxy-url", "formality", "deepl-glossary-id"],
}

# Official documentation the panel of each provider links to.
PROVIDER_DOCS = {
    "mymemory": "https://mymemory.translated.net/doc/usagelimits.php",
    "lingva": "https://github.com/thedaviddelta/lingva-translate#instances",
    "libretranslate": "https://libretranslate.com/docs/",
    "deepl": "https://developers.deepl.com/docs",
}

CREATE_JOURNAL = """async ({name, content}) => {
  const entry = await JournalEntry.create({name, pages: [{name: 'Page', type: 'text', text: {content, format: 1}}]});
  await entry.sheet.render({force: true});
  return {id: entry.id, appId: entry.sheet.id, name: entry.name};
}"""

READ_DIALOG = """title => {
  const dialogs = [...document.querySelectorAll('dialog')].filter(dialog => dialog.open);
  const dialog = dialogs.find(entry => (entry.querySelector('.window-title')?.textContent ?? '').includes(title));
  if (!dialog) return null;
  return {
    id: dialog.id,
    content: (dialog.querySelector('.window-content')?.textContent ?? '').replace(/\\s+/g, ' ').trim(),
  };
}"""

READ_CONTENT = """id => {
  const entry = game.journal.get(id);
  return entry?.pages.contents[0]?.text?.content ?? '';
}"""


STUB_PROVIDERS = """() => {
  globalThis.__clProviderRequests = [];
  const original = window.fetch;
  globalThis.__clProviderFetch = original;
  const translate = text => text
    .split(/(<[^>]*>)/)
    .map(part => (part.startsWith('<') || !part.trim() ? part : `IT ${part.trim()}`))
    .join('');
  const json = body => new Response(JSON.stringify(body), {
    status: 200,
    headers: {'Content-Type': 'application/json'},
  });
  window.fetch = async (input, init) => {
    const url = new URL(String(input), window.location.href);
    const href = url.href;
    const record = {provider: null, text: '', format: null, tags: null, glossary: null};
    if (href.startsWith('https://api.mymemory.translated.net/')) {
      record.provider = 'mymemory';
      record.text = url.searchParams.get('q') ?? '';
      record.format = 'text';
      globalThis.__clProviderRequests.push(record);
      return json({responseData: {translatedText: `IT ${record.text}`}, responseStatus: 200});
    }
    if (href.includes('/api/v1/')) {
      record.provider = 'lingva';
      const segments = url.pathname.split('/');
      record.text = decodeURIComponent(segments[segments.length - 1] ?? '');
      record.format = 'text';
      globalThis.__clProviderRequests.push(record);
      return json({translation: `IT ${record.text}`});
    }
    if (href.startsWith('http://localhost:5000/')) {
      const body = JSON.parse(init?.body ?? '{}');
      record.provider = 'libretranslate';
      record.text = body.q ?? '';
      record.format = body.format ?? null;
      globalThis.__clProviderRequests.push(record);
      return json({translatedText: translate(record.text)});
    }
    if (href.startsWith('https://deepl-api-proxy.stbaf.de/')) {
      record.provider = 'deepl';
      record.text = url.searchParams.get('text') ?? '';
      record.tags = url.searchParams.get('tag_handling');
      record.glossary = url.searchParams.get('glossary_id');
      record.format = record.tags === 'html' ? 'html' : 'text';
      globalThis.__clProviderRequests.push(record);
      return json({translations: [{text: translate(record.text)}]});
    }
    return original(input, init);
  };
}"""

RESTORE_PROVIDERS = """() => {
  if (globalThis.__clProviderFetch) window.fetch = globalThis.__clProviderFetch;
  delete globalThis.__clProviderFetch;
}"""

RESET_REQUESTS = "() => { globalThis.__clProviderRequests = []; }"
READ_REQUESTS = "() => globalThis.__clProviderRequests ?? []"


def expect(condition, message):
    """Fail the scenario with a readable message."""
    if not condition:
        raise RuntimeError(message)


def remove_leftovers(page):
    """Delete the documents a previous failed run may have left behind."""
    page.evaluate("""async marker => {
      for (const entry of game.journal.filter(entry => entry.name.includes(marker))) await entry.delete();
    }""", MARKER)


def read_settings(page, keys):
    """Read the current value of the given world settings."""
    return page.evaluate("""async keys => {
      const values = {};
      for (const key of keys) values[key] = game.settings.get('comprehend-languages', key);
      return values;
    }""", keys)


def write_settings(page, values):
    """Write world settings of the module."""
    page.evaluate("""async values => {
      for (const [key, value] of Object.entries(values)) {
        await game.settings.set('comprehend-languages', key, value);
      }
    }""", values)


def close_menu(page):
    """Close the toggle-controls menu when it is still open."""
    page.evaluate("() => ui.context?.close()")


def close_sheet(page, app_id):
    """Close a sheet without failing the scenario when it is already closed."""
    page.evaluate("""async appId => {
      const application = foundry.applications.instances.get(appId);
      if (application?.rendered) await application.close();
    }""", app_id)


def press_translate(page, app_id):
    """Open the toggle-controls menu and press the translate entry."""
    page.evaluate("appId => foundry.applications.instances.get(appId)?.bringToFront()", app_id)
    page.click("#{} {}".format(app_id, TOGGLE))
    page.wait_for_selector(MENU_ITEM, timeout=15000)
    entries = page.evaluate("""() => [...document.querySelectorAll('#context-menu .context-item')].map((item, index) => ({
      index,
      label: item.querySelector('span')?.textContent?.trim() ?? null,
    }))""")
    control = next((entry for entry in entries if entry["label"] == "Translate"), None)
    expect(control, "The sheet has no Translate control: {}".format(entries))
    page.click("{} >> nth={}".format(MENU_ITEM, control["index"]))
    return control



def wait_for_translation(page, entry_id, source):
    """Wait until the page content differs from the source text."""
    deadline = time.time() + 120
    while time.time() < deadline:
        error = page.evaluate(READ_DIALOG, ERROR_TITLE)
        expect(not error, "The provider reported an error: {}".format(error and error["content"]))
        content = page.evaluate(READ_CONTENT, entry_id)
        if content and content != source:
            return content
        page.wait_for_timeout(500)
    raise RuntimeError("The translation did not finish in time")


def translate_in_place(page, content):
    """Translate a journal page in place with the provider of the current settings."""
    page.evaluate(RESET_REQUESTS)
    entry = page.evaluate(CREATE_JOURNAL, {"name": "{}smoke".format(MARKER), "content": content})
    page.wait_for_selector("#{}".format(entry["appId"]), timeout=20000)
    try:
        press_translate(page, entry["appId"])
        translated = wait_for_translation(page, entry["id"], content)
    finally:
        close_menu(page)
        close_sheet(page, entry["appId"])
        page.evaluate("async id => { await game.journal.get(id)?.delete(); }", entry["id"])
    return {"content": translated, "requests": page.evaluate(READ_REQUESTS)}


def check_kept_syntax(content, provider):
    """Check that the markup and the Foundry expressions survived the translation."""
    expect("@UUID[Actor.abc123]{Goblin}" in content,
           "{}: the document link is lost: {}".format(provider, content))
    expect("[[/r 2d6+3 # danni]]" in content,
           "{}: the inline roll is lost: {}".format(provider, content))
    expect("<strong>" in content, "{}: the strong tag is lost: {}".format(provider, content))
    expect('class="secret"' in content, "{}: the secret class is lost: {}".format(provider, content))
    expect('data-uuid="Actor.def"' in content,
           "{}: the data-uuid attribute is lost: {}".format(provider, content))
    expect("IT Attack the" in content, "{}: the text was not translated: {}".format(provider, content))
    expect("<strong>IT goblin</strong>" in content,
           "{}: the inline text was not translated: {}".format(provider, content))


def check_requests(requests, provider, native_html, glossary=None):
    """Check what the provider received."""
    expect(requests, "{}: the stub received no request".format(provider))
    for request in requests:
        expect(request["provider"] == provider,
               "{}: a request went to {}".format(provider, request["provider"]))
        expect("@UUID" not in request["text"],
               "{}: the request leaked a document link: {}".format(provider, request["text"]))
        expect("[[" not in request["text"],
               "{}: the request leaked an inline roll: {}".format(provider, request["text"]))
        expect(request["glossary"] == glossary,
               "{}: the request carried the glossary {} instead of {}".format(
                   provider, request["glossary"], glossary))
    expect(any("__FVTT_0__" in request["text"] for request in requests),
           "{}: no request carried the protected link: {}".format(provider, requests))
    if native_html:
        expect(any("<p>" in request["text"] for request in requests),
               "{}: the markup was not sent: {}".format(provider, requests))
        expect(all(request["format"] == "html" for request in requests),
               "{}: the request did not ask for HTML: {}".format(provider, requests))
    else:
        expect(all("<" not in request["text"] for request in requests),
               "{}: a text-node request carried markup: {}".format(provider, requests))
        expect(all(request["format"] == "text" for request in requests),
               "{}: the request was not a text request: {}".format(provider, requests))




READ_PANEL = """id => {
  const root = document.querySelector('#' + CSS.escape(id));
  const panel = root.querySelector('.module-settings__provider-panel');
  const fields = new Map();
  for (const node of panel?.querySelectorAll('[data-setting]') ?? []) {
    const key = node.dataset.setting;
    if (!fields.has(key)) {
      fields.set(key, {
        key,
        tags: [],
        value: node.value ?? '',
        labelled: Boolean(node.closest('.module-settings__field')?.querySelector('label, .module-settings__label')),
        pressed: [],
      });
    }
    const field = fields.get(key);
    field.tags.push(node.tagName.toLowerCase());
    if (node.getAttribute('aria-pressed') === 'true') field.pressed.push(node.dataset.value ?? null);
  }
  return {
    buttons: [...root.querySelectorAll('[data-action="selectProvider"]')].map(button => ({
      provider: button.dataset.provider ?? null,
      label: button.textContent.trim(),
      pressed: button.getAttribute('aria-pressed'),
    })),
    title: panel?.querySelector('h4')?.textContent?.trim() ?? null,
    status: panel?.querySelector('.module-settings__provider-status')?.textContent?.trim() ?? null,
    docs: (() => {
      const link = panel?.querySelector('.module-settings__docs');
      if (!link) return null;
      return {
        text: link.textContent.trim(),
        href: link.getAttribute('href'),
        target: link.getAttribute('target'),
        rel: link.getAttribute('rel'),
        label: link.getAttribute('aria-label'),
      };
    })(),
    fields: [...fields.values()],
  };
}"""

WAIT_PROVIDER = """({id, provider}) => {
  const root = document.querySelector('#' + CSS.escape(id));
  const button = root?.querySelector('[data-action="selectProvider"][data-provider="' + provider + '"]');
  return button?.getAttribute('aria-pressed') === 'true';
}"""


def check_settings_window(page, provider):
    """Check that the window shows one provider at a time with its own settings."""
    page.evaluate("() => game.modules.get('comprehend-languages').api.openSettings()")
    page.wait_for_selector("#{} .module-settings__provider-panel [data-setting]".format(SETTINGS_ID), timeout=20000)
    panels = {}
    for candidate, expected in PROVIDER_FIELDS.items():
        if candidate != provider:
            page.click('#{} [data-action="selectProvider"][data-provider="{}"]'.format(SETTINGS_ID, candidate))
            page.wait_for_function(WAIT_PROVIDER, arg={"id": SETTINGS_ID, "provider": candidate}, timeout=15000)
        panel = page.evaluate(READ_PANEL, SETTINGS_ID)
        expect(len(panel["buttons"]) == 4, "The settings window has {} buttons".format(len(panel["buttons"])))
        pressed = [button["provider"] for button in panel["buttons"] if button["pressed"] == "true"]
        expect(pressed == [candidate],
               "The settings window marks {} instead of {}".format(pressed, candidate))
        label = next(button["label"] for button in panel["buttons"] if button["provider"] == candidate)
        expect(panel["title"] == label,
               "The panel of {} is titled {}".format(candidate, panel["title"]))
        expect(panel["status"], "The panel of {} has no status".format(candidate))
        docs = panel["docs"]
        expect(docs, "The panel of {} has no documentation link".format(candidate))
        expect(docs["href"] == PROVIDER_DOCS[candidate],
               "The panel of {} links to {}".format(candidate, docs["href"]))
        expect(docs["target"] == "_blank" and "noopener" in (docs["rel"] or ""),
               "The documentation link of {} opens in the current page: {}".format(candidate, docs))
        expect(label in (docs["label"] or ""),
               "The documentation link of {} is labelled {}".format(candidate, docs["label"]))
        keys = [field["key"] for field in panel["fields"]]
        expect(keys == expected,
               "The panel of {} shows {} instead of {}".format(candidate, keys, expected))
        expect(all(field["labelled"] for field in panel["fields"]),
               "A field of {} has no label: {}".format(candidate, panel["fields"]))
        panels[candidate] = panel
    expect(panels["deepl"]["fields"][0]["tags"] == ["input"],
           "The DeepL token is rendered as {}".format(panels["deepl"]["fields"][0]["tags"]))
    expect(panels["deepl"]["fields"][2]["tags"] == ["button", "button"],
           "The DeepL formality is rendered as {}".format(panels["deepl"]["fields"][2]["tags"]))
    expect(panels["deepl"]["fields"][2]["pressed"] == ["prefer_more"],
           "The DeepL formality marks {}".format(panels["deepl"]["fields"][2]["pressed"]))
    expect(panels["deepl"]["fields"][3]["tags"] == ["input"],
           "The DeepL glossary is rendered as {}".format(panels["deepl"]["fields"][3]["tags"]))
    expect(panels["deepl"]["fields"][3]["value"] == GLOSSARY_ID,
           "The DeepL glossary shows {}".format(panels["deepl"]["fields"][3]["value"]))
    expect(panels["libretranslate"]["fields"][0]["value"],
           "The LibreTranslate endpoint is empty")
    page.evaluate("""async id => {
      const application = foundry.applications.instances.get(id);
      if (application?.rendered) await application.close();
    }""", SETTINGS_ID)
    return panels


def run(page, context):
    """Check the four providers on a real world and clean up afterwards."""
    if context["module"]["id"] != MODULE:
        raise RuntimeError("This scenario requires {}, got {}".format(MODULE, context["module"]["id"]))
    page.wait_for_function(READY, timeout=90000)
    remove_leftovers(page)

    keys = [
        "provider",
        "in-place",
        "preserve-html",
        "source-language",
        "target-language",
        "lingva-instances",
        "libretranslate-endpoint",
        "libretranslate-token",
        "deepl-token",
        "deepl-glossary-id",
    ]
    previous = read_settings(page, keys)
    page.evaluate(STUB_PROVIDERS)
    result = {"previous": previous, "providers": {}}
    try:
        write_settings(page, {"in-place": True, "preserve-html": True})
        for provider, extra, native_html in PROVIDERS:
            write_settings(page, dict({"provider": provider}, **extra))
            translation = translate_in_place(page, SOURCE)
            check_kept_syntax(translation["content"], provider)
            check_requests(
                translation["requests"],
                provider,
                native_html,
                GLOSSARY_ID if provider == "deepl" else None,
            )
            if not native_html:
                check_spaces(translation["content"], provider)
            result["providers"][provider] = {
                "requests": len(translation["requests"]),
                "content": translation["content"],
            }

        write_settings(page, {"provider": "mymemory"})
        long_translation = translate_in_place(page, LONG_TEXT)
        lengths = [len(request["text"]) for request in long_translation["requests"]]
        expect(len(lengths) >= 3, "MyMemory received {} requests for a long paragraph".format(len(lengths)))
        expect(all(length <= 450 for length in lengths),
               "A MyMemory request is longer than 450 characters: {}".format(lengths))
        result["chunking"] = {"requests": len(lengths), "lengths": lengths}

        result["settingsWindow"] = check_settings_window(page, "mymemory")
    finally:
        close_menu(page)
        write_settings(page, previous)
        page.evaluate(RESTORE_PROVIDERS)
        remove_leftovers(page)
    return result

def check_spaces(content, provider):
    """Check that the text-node path keeps the spaces around an inline tag."""
    expect("IT Attack the <strong>" in content,
           "{}: the space before the inline tag is lost: {}".format(provider, content))
