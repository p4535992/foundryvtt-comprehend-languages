import assert from "node:assert/strict";
import test from "node:test";
import { translateDocumentByUuid, translateTextFragment } from "../src/scripts/features/translation/api-translation.ts";
import { DEEPL_PROXY_URL, translateText } from "../src/scripts/features/translation/deepl-client.ts";
import {
  GlossaryError,
  InvalidTokenError,
  NoProviderEnabledError,
  NotAuthorizedError,
  ProviderUnavailableError,
  QuotaExceededError,
  TooManyRequestsError,
  TranslationError,
  UnsupportedDocumentError,
} from "../src/scripts/features/translation/errors.ts";
import { determineFolder } from "../src/scripts/features/translation/folders.ts";
import {
  escapeHtml,
  hasTranslatableText,
  htmlToPlainText,
  splitAtParagraphs,
  splitHtml,
} from "../src/scripts/features/translation/html-text.ts";

function stubFetch(t, implementation) {
  const original = globalThis.fetch;
  globalThis.fetch = implementation;
  t.after(() => {
    globalThis.fetch = original;
  });
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

/** Document the translation API can resolve, with the fields the translators read. */
class FakeDocument {
  constructor(data) {
    Object.assign(this, data);
  }

  toObject() {
    return globalThis.foundry.utils.deepClone(this.source ?? {});
  }
}

/**
 * Stub the Foundry globals the translation API reads, and restore them afterwards.
 * @param t Test context that owns the cleanup.
 * @param options Caller role and stored settings.
 */
function stubTranslationWorld(t, { isGM = true, values = {} } = {}) {
  const previous = {
    game: globalThis.game,
    ui: globalThis.ui,
    CONST: globalThis.CONST,
    foundry: globalThis.foundry,
    JournalEntry: globalThis.JournalEntry,
    JournalEntryPage: globalThis.JournalEntryPage,
    Item: globalThis.Item,
    Actor: globalThis.Actor,
  };
  const world = {
    stored: { ...values },
    writes: [],
    notifications: [],
    user: { isGM },
    resolved: null,
    resolve(uuid) {
      return this.resolved ? this.resolved(uuid) : null;
    },
  };
  globalThis.JournalEntry = class JournalEntry extends FakeDocument {};
  globalThis.JournalEntryPage = class JournalEntryPage extends FakeDocument {};
  globalThis.Item = class Item extends FakeDocument {};
  globalThis.Actor = class Actor extends FakeDocument {};
  globalThis.CONST = { JOURNAL_ENTRY_PAGE_FORMATS: { HTML: 1 } };
  globalThis.ui = { notifications: { info: (message) => world.notifications.push(message) } };
  globalThis.game = {
    user: world.user,
    i18n: { format: (key, data) => `${key} ${JSON.stringify(data)}`, localize: (key) => key },
    settings: {
      get: (namespace, key) => world.stored[key],
      async set(namespace, key, value) {
        world.writes.push({ key, value });
        world.stored[key] = value;
        return value;
      },
    },
  };
  globalThis.foundry = {
    utils: {
      fromUuid: (uuid) => world.resolve(uuid),
      deepClone: (value) => JSON.parse(JSON.stringify(value)),
      getProperty: (object, path) => path.split(".").reduce((value, part) => value?.[part], object),
    },
  };
  t.after(() => {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[name];
      else globalThis[name] = value;
    }
  });
  return world;
}

/** Journal page of the translation tests, recording the updates it receives. */
function journalPage({ id = "page", name = "Page", content = "<p>Hello</p>" } = {}) {
  return new globalThis.JournalEntryPage({
    id,
    name,
    text: { content, format: 1 },
    source: { _id: id, name, text: { content, format: 1 } },
    updates: [],
    async update(data) {
      this.updates.push(data);
    },
  });
}

/** Journal entry of the translation tests. */
function journalEntry(pages, { id = "entry", name = "Entry" } = {}) {
  const entry = new globalThis.JournalEntry({
    id,
    uuid: `JournalEntry.${id}`,
    name,
    pages,
    folder: null,
    source: { _id: id, name },
  });
  for (const page of pages) page.parent = entry;
  return entry;
}

/** Item of the translation tests, with a description the module reads. */
function item({ id = "item", name = "Sword", description = "<p>Hello</p>" } = {}) {
  return new globalThis.Item({
    id,
    uuid: `Item.${id}`,
    name,
    folder: null,
    system: { description: { value: description } },
    source: { _id: id, name },
  });
}

test("deconstructs HTML properly", () => {
  assert.deepEqual(splitHtml("<a>Hello</a><p>World</p>"), ["<a>", "Hello", "</a>", "<p>", "World", "</p>"]);
});

test("deconstructs simple HTML", () => {
  assert.deepEqual(splitHtml("<p>World</p>"), ["<p>", "World", "</p>"]);
});

test("deconstructs empty string", () => {
  assert.deepEqual(splitHtml(""), []);
});

test("deconstructs nested HTML", () => {
  assert.deepEqual(splitHtml("<a><p>Hello World</p></a>"), ["<a>", "<p>", "Hello World", "</p>", "</a>"]);
});

test("splits text at </p> tag", () => {
  assert.deepEqual(splitAtParagraphs("<p>Hello World</p><p>I am inevitable</p>"), [
    "<p>Hello World</p>",
    "<p>I am inevitable</p>",
  ]);
});

test("splits text at </p> tag with dangling text", () => {
  assert.deepEqual(splitAtParagraphs("<p>Hello World</p><p>I am inevitable</p>Dangle"), [
    "<p>Hello World</p>",
    "<p>I am inevitable</p>",
    "Dangle",
  ]);
});

test("reduces an HTML fragment to its plain text", () => {
  assert.equal(htmlToPlainText("<p>Hello <strong>world</strong></p><p>Second</p>"), "Hello world\nSecond");
  assert.equal(htmlToPlainText("<p>a<br>b</p>"), "a\nb");
  assert.equal(htmlToPlainText("<p>&amp; &lt;tag&gt; &quot;q&quot;</p>"), '& <tag> "q"');
});

test("escapes the markup characters of a plain text", () => {
  assert.equal(escapeHtml('<a href="x">&</a>'), "&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;");
});

test("returns the translated text for a successful response", async (t) => {
  let request;
  stubFetch(t, async (url, init) => {
    request = { url: String(url), init };
    return jsonResponse({ translations: [{ text: "Test" }] });
  });

  assert.equal(await translateText("Hello", "token", "DE"), "Test");
  assert.match(request.url, /^https:\/\/deepl-api-proxy\.stbaf\.de\/v2\/translate\?/u);
  assert.equal(request.init.headers.Authorization, "DeepL-Auth-Key token");
  const query = new URL(request.url).searchParams;
  assert.equal(query.get("text"), "Hello");
  assert.equal(query.get("target_lang"), "DE");
  assert.equal(query.get("source_lang"), "EN");
  assert.equal(query.get("tag_handling"), "html");
  assert.equal(query.get("formality"), "prefer_more");
  assert.equal(query.get("glossary_id"), null);
});

test("sends the requested formality, source language, and format", async (t) => {
  let request;
  stubFetch(t, async (url) => {
    request = String(url);
    return jsonResponse({ translations: [{ text: "Test" }] });
  });

  await translateText("Hello", "token", "IT", { formality: "prefer_less", sourceLang: "de" });
  const query = new URL(request).searchParams;
  assert.equal(query.get("formality"), "prefer_less");
  assert.equal(query.get("source_lang"), "DE");
  assert.equal(query.get("tag_handling"), "html");

  await translateText("Hello", "token", "IT", { isHtml: false, sourceLang: "auto" });
  const plain = new URL(request).searchParams;
  assert.equal(plain.get("source_lang"), null);
  assert.equal(plain.get("tag_handling"), null);
});

test("sends the configured glossary with the request", async (t) => {
  let request;
  stubFetch(t, async (url) => {
    request = String(url);
    return jsonResponse({ translations: [{ text: "Test" }] });
  });

  await translateText("Hello", "token", "IT", { glossaryId: " def3a26b-3e84-45b3-84ae-0c0aaf3525f7 " });
  assert.equal(new URL(request).searchParams.get("glossary_id"), "def3a26b-3e84-45b3-84ae-0c0aaf3525f7");

  await translateText("Hello", "token", "IT", { glossaryId: "   " });
  assert.equal(new URL(request).searchParams.get("glossary_id"), null);
});

test("reports a glossary without the language pair as a glossary error", async (t) => {
  stubFetch(t, async () => new Response("", { status: 400 }));
  await assert.rejects(translateText(" ", "token", "DE", { glossaryId: "def3a26b" }), (error) => {
    assert.ok(error instanceof GlossaryError);
    assert.match(error.message, /no dictionary for the language pair/u);
    return true;
  });
  await assert.rejects(translateText(" ", "token", "DE"), (error) => {
    assert.ok(error instanceof TranslationError);
    assert.equal(error.message, "Unknown Error");
    return true;
  });
});

test("reports a blocked DeepL request as an unreachable provider", async (t) => {
  let calls = 0;
  stubFetch(t, async () => {
    calls += 1;
    throw new TypeError("Failed to fetch");
  });

  await assert.rejects(translateText("Hello", "token", "DE"), (error) => {
    assert.ok(error instanceof ProviderUnavailableError);
    assert.equal(error.message, "The DeepL translation service is not reachable.");
    assert.equal(error.cause.message, "Failed to fetch");
    return true;
  });
  assert.equal(calls, 1);
});

test("routes the request through the configured proxy", async (t) => {
  let request;
  stubFetch(t, async (url) => {
    request = String(url);
    return jsonResponse({ translations: [{ text: "Test" }] });
  });

  await translateText("Hello", "token", "IT", { proxyUrl: "https://proxy.example/v2/translate" });
  assert.match(request, /^https:\/\/proxy\.example\/v2\/translate\?text=Hello/u);
});

test("keeps the default proxy of the module", () => {
  assert.equal(DEEPL_PROXY_URL, "https://deepl-api-proxy.stbaf.de/v2/translate?");
});

test("returns an error when the monthly API quota is exceeded", async (t) => {
  stubFetch(t, async () => new Response("", { status: 456 }));
  await assert.rejects(translateText(" ", "token", "DE"), (error) => {
    assert.ok(error instanceof QuotaExceededError);
    assert.match(error.message, /monthly DeepL API quota/u);
    return true;
  });
});

test("returns an unauthorized error for 401", async (t) => {
  stubFetch(t, async () => new Response("", { status: 401 }));
  await assert.rejects(translateText(" ", "token", "DE"), (error) => {
    assert.ok(error instanceof InvalidTokenError);
    assert.match(error.message, /token is invalid/u);
    return true;
  });
});

test("returns an unauthorized error for 403", async (t) => {
  stubFetch(t, async () => new Response("", { status: 403 }));
  await assert.rejects(translateText(" ", "token", "DE"), (error) => {
    assert.ok(error instanceof InvalidTokenError);
    return true;
  });
});

test("reports a rate-limited response as a typed error after the retries", async (t) => {
  let calls = 0;
  stubFetch(t, async () => {
    calls += 1;
    return new Response("", { status: 429 });
  });
  await assert.rejects(translateText(" ", "token", "DE"), (error) => error instanceof TooManyRequestsError);
  assert.equal(calls, 6);
});

test("reports an unknown status as a translation error", async (t) => {
  stubFetch(t, async () => new Response("", { status: 503 }));
  await assert.rejects(translateText(" ", "token", "DE"), (error) => {
    assert.ok(error instanceof TranslationError);
    assert.equal(error.message, "Unknown Error");
    return true;
  });
});

test("rejects a response without a translation", async (t) => {
  stubFetch(t, async () => jsonResponse({ translations: [] }));
  await assert.rejects(translateText(" ", "token", "DE"), /did not contain a translation/u);
});

test("retries a rate-limited request before failing", async (t) => {
  let calls = 0;
  stubFetch(t, async () => {
    calls += 1;
    if (calls === 1) return new Response("", { status: 429 });
    return jsonResponse({ translations: [{ text: "ok" }] });
  });

  assert.equal(await translateText("x", "token", "DE"), "ok");
  assert.equal(calls, 2);
});

test("reports whether an HTML fragment carries text", () => {
  assert.equal(hasTranslatableText("<p>Hello</p>"), true);
  assert.equal(hasTranslatableText("Hello"), true);
  assert.equal(hasTranslatableText("Hello <br>"), true);
  assert.equal(hasTranslatableText("<p></p>"), false);
  assert.equal(hasTranslatableText("<p> </p><br>"), false);
  assert.equal(hasTranslatableText(""), false);
});

test("the translation API rejects a caller that is not a Gamemaster", async (t) => {
  const world = stubTranslationWorld(t, { isGM: false });
  world.resolved = async () => item();

  await assert.rejects(translateDocumentByUuid("Item.item"), NotAuthorizedError);
});

test("the translation API rejects a UUID that names no translatable document", async (t) => {
  const world = stubTranslationWorld(t);

  await assert.rejects(translateDocumentByUuid("Scene.scene"), UnsupportedDocumentError);
  world.resolved = async () => ({ name: "Scene", uuid: "Scene.scene" });
  await assert.rejects(translateDocumentByUuid("Scene.scene"), UnsupportedDocumentError);
});

test("the translation API rejects a target language the module does not support", async (t) => {
  const world = stubTranslationWorld(t);
  world.resolved = async () => item();

  await assert.rejects(translateDocumentByUuid("Item.item", { targetLanguage: "xx" }), TranslationError);
});

test("the translation API reports a world without an enabled provider", async (t) => {
  const world = stubTranslationWorld(t, { values: { "mymemory-enabled": false } });
  world.resolved = async () => item();

  await assert.rejects(translateDocumentByUuid("Item.item"), NoProviderEnabledError);
});

test("the translation API reports the missing key of the selected provider", async (t) => {
  const world = stubTranslationWorld(t, { values: { provider: "deepl" } });
  world.resolved = async () => item();

  await assert.rejects(translateDocumentByUuid("Item.item"), InvalidTokenError);
});

test("the translation API reads the key of the selected provider, not the DeepL one", async (t) => {
  const world = stubTranslationWorld(t, {
    values: { provider: "microsoft", "microsoft-token": "key", "preserve-html": false },
  });
  world.resolved = async () => item();
  stubFetch(t, async () => {
    throw new TypeError("Failed to fetch");
  });

  // The run reaches the provider instead of stopping at the missing DeepL token.
  await assert.rejects(translateDocumentByUuid("Item.item", { inPlace: true }), ProviderUnavailableError);
});

test("the translation API translates a journal entry in place by UUID", async (t) => {
  const world = stubTranslationWorld(t, { values: { "preserve-html": false } });
  const page = journalPage();
  const entry = journalEntry([page]);
  world.resolved = async () => entry;
  stubFetch(t, async () => jsonResponse({ responseData: { translatedText: "Hallo" }, responseStatus: "200" }));

  assert.deepEqual(await translateDocumentByUuid("JournalEntry.entry", { inPlace: true }), {
    uuid: "JournalEntry.entry",
    name: "Entry",
    type: "JournalEntry",
    inPlace: true,
  });
  assert.deepEqual(page.updates, [{ text: { content: "<p>Hallo</p>", format: 1 } }]);
});

test("the translation API translates the entry that owns a journal page UUID", async (t) => {
  const world = stubTranslationWorld(t, { values: { "preserve-html": false } });
  const entry = journalEntry([journalPage()]);
  const pageUuid = "JournalEntry.entry.JournalEntryPage.page";
  world.resolved = async (uuid) => (uuid === pageUuid ? entry.pages[0] : null);
  stubFetch(t, async () => jsonResponse({ responseData: { translatedText: "Hallo" }, responseStatus: "200" }));

  const outcome = await translateDocumentByUuid(pageUuid, { inPlace: true });
  assert.equal(outcome.uuid, "JournalEntry.entry");
  assert.equal(outcome.type, "JournalEntry");
});

test("the translation API creates the translated copy and records it", async (t) => {
  const world = stubTranslationWorld(t, { values: { "preserve-html": false } });
  const page = journalPage();
  const entry = journalEntry([page]);
  const created = journalEntry([page], { id: "copy", name: "Entry_DE" });
  world.resolved = async () => entry;
  globalThis.JournalEntry.createDocuments = async (sources) => {
    world.sources = sources;
    return [created];
  };
  stubFetch(t, async () => jsonResponse({ responseData: { translatedText: "Hallo" }, responseStatus: "200" }));

  assert.deepEqual(await translateDocumentByUuid("JournalEntry.entry"), {
    uuid: "JournalEntry.copy",
    name: "Entry_DE",
    type: "JournalEntry",
    inPlace: false,
  });
  assert.equal(world.sources.length, 1);
  assert.equal(world.sources[0].name, "Entry_DE");
  assert.equal(world.sources[0].folder, null);
  assert.deepEqual(world.sources[0].pages[0].text, { content: "<p>Hallo</p>", format: 1 });
  assert.deepEqual(world.writes, [
    {
      key: "translation-map",
      value: { "JournalEntry.entry": { DE: { uuid: "JournalEntry.copy", pages: { page: "page" } } } },
    },
  ]);
});

test("the separate folder is named after the original and the language", async (t) => {
  stubTranslationWorld(t);
  const created = [];
  globalThis.game.folders = [];
  const previousFolder = globalThis.Folder;
  globalThis.Folder = {
    async createDocuments(sources) {
      created.push(...sources);
      return sources.map((source) => ({ ...source }));
    },
  };
  t.after(() => {
    if (previousFolder === undefined) delete globalThis.Folder;
    else globalThis.Folder = previousFolder;
  });

  const document = new globalThis.JournalEntry({ folder: { name: "Chapters", type: "JournalEntry" } });
  const folder = await determineFolder(document, {
    separateFolder: true,
    translateFolderName: false,
    targetLanguage: "DE",
  });

  assert.equal(folder.name, "Chapters_DE");
  assert.deepEqual(created, [{ name: "Chapters_DE", type: "JournalEntry" }]);
});

test("the translation API reports a document without text instead of creating a copy", async (t) => {
  const world = stubTranslationWorld(t);
  world.resolved = async () => journalEntry([journalPage({ content: "<p> </p>" })]);

  assert.equal(await translateDocumentByUuid("JournalEntry.entry"), null);
});

test("the translation API translates a text fragment with the stored preferences", async (t) => {
  stubTranslationWorld(t, { isGM: false, values: { "preserve-html": false } });
  const requests = [];
  stubFetch(t, async (url) => {
    requests.push(String(url));
    return jsonResponse({ responseData: { translatedText: "Hallo" }, responseStatus: "200" });
  });

  assert.equal(await translateTextFragment("Hello", { targetLanguage: "DE" }), "<p>Hallo</p>");
  assert.match(requests[0], /langpair=en%7CDE/u);
});
