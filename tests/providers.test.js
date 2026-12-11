import assert from "node:assert/strict";
import test from "node:test";
import { splitIntoChunks } from "../src/scripts/features/translation/chunker.ts";
import {
  DailyLimitError,
  InvalidTokenError,
  ProviderUnavailableError,
  TooManyRequestsError,
} from "../src/scripts/features/translation/errors.ts";
import { protectFoundrySyntax, restoreFoundrySyntax } from "../src/scripts/features/translation/foundry-sanitizer.ts";
import { DeepLProvider } from "../src/scripts/features/translation/providers/deepl-provider.ts";
import { LibreTranslateProvider } from "../src/scripts/features/translation/providers/libretranslate-provider.ts";
import { LingvaProvider } from "../src/scripts/features/translation/providers/lingva-provider.ts";
import { MyMemoryProvider } from "../src/scripts/features/translation/providers/mymemory-provider.ts";
import { createProvider } from "../src/scripts/features/translation/providers/provider-factory.ts";
import { translateHtml, translatePlainText } from "../src/scripts/features/translation/translation-pipeline.ts";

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

function settings(overrides = {}) {
  return {
    provider: "libretranslate",
    sourceLanguage: "en",
    targetLanguage: "IT",
    preserveHtml: true,
    formality: "prefer_more",
    inPlace: false,
    separateFolder: false,
    translateFolderName: false,
    translateDocumentNames: false,
    myMemoryEmail: "",
    lingvaInstances: [],
    libreTranslateEndpoint: "http://localhost:5000/translate",
    libreTranslateToken: "",
    deepLToken: "",
    deepLProxyUrl: "",
    deepLGlossaryId: "",
    ...overrides,
  };
}

test("keeps a text that fits in one chunk", () => {
  assert.deepEqual(splitIntoChunks("Ciao mondo", 20), ["Ciao mondo"]);
});

test("splits a long text without losing a character", () => {
  const text = "Prima frase. Seconda frase. Terza frase.";
  const chunks = splitIntoChunks(text, 20);
  assert.ok(chunks.length > 1);
  assert.equal(chunks.join(""), text);
  for (const chunk of chunks) assert.ok(chunk.length <= 20);
  assert.equal(chunks[0], "Prima frase. ");
});

test("never splits a protected Foundry expression", () => {
  const text = `${"a".repeat(10)}__FVTT_0__${"b".repeat(10)}`;
  const chunks = splitIntoChunks(text, 12);
  assert.equal(chunks.join(""), text);
  for (const chunk of chunks) {
    if (chunk.includes("__")) assert.match(chunk, /__FVTT_0__/u);
  }
});

test("rejects an invalid chunk length", () => {
  assert.throws(() => splitIntoChunks("text", 0), RangeError);
});

test("protects every Foundry expression of a fragment", () => {
  const html =
    "<p>Attack @UUID[Actor.abc123]{Goblin} with @Actor[def456] and [[/r 2d6+3 # danni]]</p>" +
    "<p>@Compendium[dnd5e.monsters.Actor.xyz]{Orco} [[1d20]]</p>";
  const { text, tokens } = protectFoundrySyntax(html);

  assert.equal(tokens.length, 5);
  assert.equal(tokens[0], "@UUID[Actor.abc123]{Goblin}");
  assert.equal(tokens[1], "@Actor[def456]");
  assert.equal(tokens[2], "[[/r 2d6+3 # danni]]");
  assert.equal(tokens[3], "@Compendium[dnd5e.monsters.Actor.xyz]{Orco}");
  assert.equal(tokens[4], "[[1d20]]");
  assert.doesNotMatch(text, /@UUID|@Actor|@Compendium|\[\[/u);
  assert.match(text, /__FVTT_0__/u);
});

test("restores the protected expressions of a translation", () => {
  const html = "<p>Attack @UUID[Actor.abc]{Goblin} with [[/r 2d6]]</p>";
  const { text, tokens } = protectFoundrySyntax(html);
  const restored = restoreFoundrySyntax(text.replace("Attack", "Attacca").replace("with", "con"), tokens);

  assert.deepEqual(restored.missing, []);
  assert.equal(restored.text, "<p>Attacca @UUID[Actor.abc]{Goblin} con [[/r 2d6]]</p>");
});

test("tolerates the spaces a translator adds around a placeholder", () => {
  const { tokens } = protectFoundrySyntax("@UUID[Actor.abc]{Goblin}");
  const restored = restoreFoundrySyntax("Attacca __ FVTT_0 __ ora", tokens);

  assert.equal(restored.text, "Attacca @UUID[Actor.abc]{Goblin} ora");
  assert.deepEqual(restored.missing, []);
});

test("reports the placeholders a translator dropped", () => {
  const { tokens } = protectFoundrySyntax("[[1d20]] e [[1d6]]");
  const restored = restoreFoundrySyntax("tira __FVTT_0__", tokens);

  assert.equal(restored.text, "tira [[1d20]]");
  assert.deepEqual(restored.missing, [1]);
});

test("asks MyMemory for a translation with the configured languages", async (t) => {
  let request;
  stubFetch(t, async (url) => {
    request = String(url);
    return jsonResponse({ responseData: { translatedText: "Ciao &amp; benvenuto" }, responseStatus: 200 });
  });

  const provider = new MyMemoryProvider({ email: "gm@example.com" });
  assert.equal(await provider.translate({ text: "Hello & welcome", targetLang: "it" }), "Ciao & benvenuto");
  assert.match(request, /^https:\/\/api\.mymemory\.translated\.net\/get\?/u);

  const query = new URL(request).searchParams;
  assert.equal(query.get("q"), "Hello & welcome");
  assert.equal(query.get("langpair"), "en|it");
  assert.equal(query.get("de"), "gm@example.com");
  assert.equal(provider.supportsNativeHtml, false);
});

test("replaces the automatic source language MyMemory does not accept", async (t) => {
  let request;
  stubFetch(t, async (url) => {
    request = String(url);
    return jsonResponse({ responseData: { translatedText: "ok" }, responseStatus: "200" });
  });

  await new MyMemoryProvider().translate({ text: "Hello", targetLang: "it", sourceLang: "auto" });
  assert.equal(new URL(request).searchParams.get("langpair"), "en|it");
  assert.equal(new URL(request).searchParams.get("de"), null);
});

test("maps the MyMemory failures to typed errors", async (t) => {
  stubFetch(t, async () => new Response("", { status: 429 }));
  await assert.rejects(new MyMemoryProvider().translate({ text: "x", targetLang: "it" }), TooManyRequestsError);

  stubFetch(t, async () =>
    jsonResponse({
      responseData: { translatedText: "MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY" },
      responseStatus: 200,
    }),
  );
  await assert.rejects(new MyMemoryProvider().translate({ text: "x", targetLang: "it" }), DailyLimitError);
});

test("falls back to the next Lingva instance", async (t) => {
  const calls = [];
  stubFetch(t, async (url) => {
    calls.push(String(url));
    if (String(url).startsWith("https://down.example")) throw new Error("offline");
    return jsonResponse({ translation: "Ciao" });
  });

  const provider = new LingvaProvider({ instances: ["https://down.example", "https://up.example/"] });
  assert.equal(await provider.translate({ text: "Hello", targetLang: "it", sourceLang: "en" }), "Ciao");
  assert.deepEqual(calls, ["https://down.example/api/v1/en/it/Hello", "https://up.example/api/v1/en/it/Hello"]);
});

test("reports every Lingva instance as unavailable", async (t) => {
  stubFetch(t, async () => new Response("", { status: 503 }));
  const provider = new LingvaProvider({ instances: ["https://first.example"] });
  await assert.rejects(provider.translate({ text: "Hello", targetLang: "it" }), ProviderUnavailableError);
});

test("reports a blocked request as an unreachable provider", async (t) => {
  stubFetch(t, async () => {
    throw new TypeError("Failed to fetch");
  });

  await assert.rejects(new MyMemoryProvider().translate({ text: "Hello", targetLang: "it" }), ProviderUnavailableError);
  await assert.rejects(
    new LibreTranslateProvider({ endpoint: "http://translate.local/translate" }).translate({
      text: "Hello",
      targetLang: "it",
    }),
    ProviderUnavailableError,
  );
  await assert.rejects(
    new LingvaProvider({ instances: ["https://first.example"] }).translate({ text: "Hello", targetLang: "it" }),
    ProviderUnavailableError,
  );
});

test("posts an HTML fragment to LibreTranslate", async (t) => {
  let request;
  stubFetch(t, async (url, init) => {
    request = { url: String(url), init };
    return jsonResponse({ translatedText: "<p>Ciao</p>" });
  });

  const provider = new LibreTranslateProvider({ endpoint: "http://translate.local/translate" });
  assert.equal(
    await provider.translate({ text: "<p>Hello</p>", targetLang: "it", sourceLang: "en", isHtml: true }),
    "<p>Ciao</p>",
  );
  assert.equal(request.url, "http://translate.local/translate");
  assert.equal(request.init.method, "POST");
  assert.deepEqual(JSON.parse(request.init.body), {
    q: "<p>Hello</p>",
    source: "en",
    target: "it",
    format: "html",
  });
  assert.equal(provider.supportsNativeHtml, true);
});

test("sends the LibreTranslate token and maps its failures", async (t) => {
  let body;
  stubFetch(t, async (_url, init) => {
    body = JSON.parse(init.body);
    return jsonResponse({ translatedText: "Ciao" });
  });

  const provider = new LibreTranslateProvider({ endpoint: "http://translate.local/translate", token: "secret" });
  await provider.translate({ text: "Hello", targetLang: "it", isHtml: false });
  assert.equal(body.api_key, "secret");
  assert.equal(body.format, "text");

  stubFetch(t, async () => new Response("", { status: 403 }));
  await assert.rejects(provider.translate({ text: "Hello", targetLang: "it" }), InvalidTokenError);

  stubFetch(t, async () => new Response("", { status: 429 }));
  await assert.rejects(provider.translate({ text: "Hello", targetLang: "it" }), TooManyRequestsError);
});

test("sends the DeepL options of the provider", async (t) => {
  let request;
  stubFetch(t, async (url, init) => {
    request = { url: String(url), init };
    return jsonResponse({ translations: [{ text: "Ciao" }] });
  });

  const provider = new DeepLProvider({
    token: "token",
    formality: "prefer_less",
    glossaryId: "def3a26b-3e84-45b3-84ae-0c0aaf3525f7",
  });
  await provider.translate({ text: "Ciao", targetLang: "IT", sourceLang: "en", isHtml: false });

  const query = new URL(request.url).searchParams;
  assert.equal(query.get("source_lang"), "EN");
  assert.equal(query.get("formality"), "prefer_less");
  assert.equal(query.get("tag_handling"), null);
  assert.equal(query.get("glossary_id"), "def3a26b-3e84-45b3-84ae-0c0aaf3525f7");
  assert.equal(request.init.headers.Authorization, "DeepL-Auth-Key token");
  assert.equal(provider.supportsNativeHtml, true);
});

test("sends no glossary when the provider has none", async (t) => {
  let request;
  stubFetch(t, async (url) => {
    request = String(url);
    return jsonResponse({ translations: [{ text: "Ciao" }] });
  });

  await new DeepLProvider({ token: "token" }).translate({ text: "Ciao", targetLang: "IT" });
  assert.equal(new URL(request).searchParams.get("glossary_id"), null);
});

test("builds the engine selected in the settings", () => {
  assert.equal(createProvider(settings({ provider: "mymemory" })).id, "mymemory");
  assert.equal(createProvider(settings({ provider: "lingva" })).id, "lingva");
  assert.equal(createProvider(settings({ provider: "libretranslate" })).id, "libretranslate");
  assert.equal(createProvider(settings({ provider: "deepl" })).id, "deepl");
});

test("translates the paragraphs of an HTML fragment one at a time", async (t) => {
  const texts = [];
  stubFetch(t, async (_url, init) => {
    texts.push(JSON.parse(init.body).q);
    return jsonResponse({ translatedText: `<p>t${texts.length}</p>` });
  });

  assert.equal(await translateHtml("<p>A</p><p>B</p>", settings()), "<p>t1</p><p>t2</p>");
  assert.deepEqual(texts, ["<p>A</p>", "<p>B</p>"]);
});

test("keeps the fragments without text and does not request them", async (t) => {
  const texts = [];
  stubFetch(t, async (_url, init) => {
    texts.push(JSON.parse(init.body).q);
    return jsonResponse({ translatedText: "<p>t</p>" });
  });

  assert.equal(await translateHtml("<p></p><p>B</p>", settings()), "<p></p><p>t</p>");
  assert.deepEqual(texts, ["<p>B</p>"]);
});

test("sends the Foundry expressions as placeholders and restores them", async (t) => {
  let sent;
  stubFetch(t, async (_url, init) => {
    sent = JSON.parse(init.body).q;
    return jsonResponse({ translatedText: sent.replace("Attack", "Attacca") });
  });

  const html = "<p>Attack @UUID[Actor.abc]{Goblin} with [[/r 2d6+3 # danni]]</p>";
  const translated = await translateHtml(html, settings());

  assert.equal(sent, "<p>Attack __FVTT_0__ with __FVTT_1__</p>");
  assert.equal(translated, "<p>Attacca @UUID[Actor.abc]{Goblin} with [[/r 2d6+3 # danni]]</p>");
});

test("translates a plain text when the HTML is not preserved", async (t) => {
  let sent;
  stubFetch(t, async (url) => {
    sent = new URL(String(url)).searchParams.get("q");
    return jsonResponse({ responseData: { translatedText: "Ciao mondo" }, responseStatus: 200 });
  });

  const translated = await translateHtml(
    "<p>Hello <strong>world</strong></p>",
    settings({ provider: "mymemory", preserveHtml: false }),
  );
  assert.equal(translated, "<p>Ciao mondo</p>");
  assert.equal(sent, "Hello world");
});

test("translates a document name with the selected provider", async (t) => {
  let query;
  stubFetch(t, async (url) => {
    query = new URL(String(url)).searchParams;
    return jsonResponse({ responseData: { translatedText: "Il Goblin" }, responseStatus: 200 });
  });

  assert.equal(await translatePlainText("The Goblin", settings({ provider: "mymemory" })), "Il Goblin");
  assert.equal(query.get("langpair"), "en|IT");
});
