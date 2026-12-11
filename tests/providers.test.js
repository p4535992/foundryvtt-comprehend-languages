import assert from "node:assert/strict";
import test from "node:test";
import { splitIntoChunks } from "../src/scripts/features/translation/chunker.ts";
import {
  DailyLimitError,
  GlossaryError,
  InvalidTokenError,
  NoProviderEnabledError,
  ProviderUnavailableError,
  QuotaExceededError,
  TooManyRequestsError,
  TranslationError,
} from "../src/scripts/features/translation/errors.ts";
import { protectFoundrySyntax, restoreFoundrySyntax } from "../src/scripts/features/translation/foundry-sanitizer.ts";
import { MICROSOFT_ENDPOINT, microsoftLanguage } from "../src/scripts/features/translation/microsoft-client.ts";
import {
  ChainProvider,
  resetExhaustedProviders,
} from "../src/scripts/features/translation/providers/chain-provider.ts";
import { DeepLProvider } from "../src/scripts/features/translation/providers/deepl-provider.ts";
import { LibreTranslateProvider } from "../src/scripts/features/translation/providers/libretranslate-provider.ts";
import { LingvaProvider } from "../src/scripts/features/translation/providers/lingva-provider.ts";
import { MicrosoftProvider } from "../src/scripts/features/translation/providers/microsoft-provider.ts";
import { MyMemoryProvider } from "../src/scripts/features/translation/providers/mymemory-provider.ts";
import {
  createProvider,
  enabledProviders,
  hasUsableProvider,
} from "../src/scripts/features/translation/providers/provider-factory.ts";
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

function preferences(overrides = {}) {
  return {
    mymemory: { enabled: true, priority: 1 },
    lingva: { enabled: true, priority: 2 },
    libretranslate: { enabled: true, priority: 3 },
    deepl: { enabled: true, priority: 4 },
    microsoft: { enabled: true, priority: 5 },
    ...overrides,
  };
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
    microsoftToken: "",
    microsoftRegion: "",
    microsoftProxyUrl: "",
    providerChain: false,
    providers: preferences(),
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

test("posts the protected markup to Microsoft Translator", async (t) => {
  let request;
  stubFetch(t, async (url, init) => {
    request = { url: String(url), init };
    return jsonResponse([{ translations: [{ text: "Ciao", to: "it" }] }]);
  });

  const provider = new MicrosoftProvider({ token: "key", region: "westeurope" });
  const translated = await provider.translate({ text: "<p>Hello</p>", targetLang: "IT", sourceLang: "en" });

  const url = new URL(request.url);
  const query = url.searchParams;
  assert.equal(`${url.origin}${url.pathname}`, MICROSOFT_ENDPOINT);
  assert.equal(query.get("api-version"), "3.0");
  assert.equal(query.get("to"), "it");
  assert.equal(query.get("from"), "en");
  assert.equal(query.get("textType"), "html");
  assert.equal(request.init.method, "POST");
  assert.equal(request.init.headers["Ocp-Apim-Subscription-Key"], "key");
  assert.equal(request.init.headers["Ocp-Apim-Subscription-Region"], "westeurope");
  assert.deepEqual(JSON.parse(request.init.body), [{ Text: "<p>Hello</p>" }]);
  assert.equal(translated, "Ciao");
  assert.equal(provider.supportsNativeHtml, true);
});

test("leaves the source language and the region out when the provider has none", async (t) => {
  let request;
  stubFetch(t, async (url, init) => {
    request = { url: String(url), init };
    return jsonResponse([{ translations: [{ text: "Ciao" }] }]);
  });

  await new MicrosoftProvider({ token: "key" }).translate({
    text: "Hello",
    targetLang: "ZH",
    sourceLang: "auto",
    isHtml: false,
  });

  const query = new URL(request.url).searchParams;
  assert.equal(query.get("to"), "zh-Hans");
  assert.equal(query.get("from"), null);
  assert.equal(query.get("textType"), null);
  assert.equal(request.init.headers["Ocp-Apim-Subscription-Region"], undefined);
});

test("converts the stored language codes to the Microsoft ones", () => {
  assert.equal(microsoftLanguage("IT"), "it");
  assert.equal(microsoftLanguage("de"), "de");
  assert.equal(microsoftLanguage("ZH"), "zh-Hans");
});

test("maps the Microsoft Translator failures to typed errors", async (t) => {
  let respond = () => new Response("", { status: 401 });
  stubFetch(t, async () => respond());

  const provider = new MicrosoftProvider({ token: "key" });
  await assert.rejects(provider.translate({ text: "Hello", targetLang: "IT" }), InvalidTokenError);

  respond = () => jsonResponse({ error: { code: 403001 } }, 403);
  await assert.rejects(provider.translate({ text: "Hello", targetLang: "IT" }), QuotaExceededError);

  respond = () => jsonResponse({ error: { code: 403000 } }, 403);
  await assert.rejects(provider.translate({ text: "Hello", targetLang: "IT" }), InvalidTokenError);

  respond = () => new Response("", { status: 400 });
  await assert.rejects(provider.translate({ text: "Hello", targetLang: "IT" }), TranslationError);

  respond = () => jsonResponse([{ translations: [] }]);
  await assert.rejects(provider.translate({ text: "Hello", targetLang: "IT" }), TranslationError);

  respond = () => new Response("", { status: 429 });
  await assert.rejects(provider.translate({ text: "Hello", targetLang: "IT" }), TooManyRequestsError);
});

test("builds the engine selected in the settings", () => {
  assert.equal(createProvider(settings({ provider: "mymemory" })).id, "mymemory");
  assert.equal(createProvider(settings({ provider: "lingva" })).id, "lingva");
  assert.equal(createProvider(settings({ provider: "libretranslate" })).id, "libretranslate");
  assert.equal(createProvider(settings({ provider: "deepl" })).id, "deepl");
  assert.equal(createProvider(settings({ provider: "microsoft" })).id, "microsoft");
});

test("reports the readiness and the fallback of every provider", () => {
  assert.equal(new DeepLProvider({ token: "" }).isReady(), false);
  assert.equal(new DeepLProvider({ token: "token" }).isReady(), true);
  assert.equal(new MicrosoftProvider({ token: "" }).isReady(), false);
  assert.equal(new MicrosoftProvider({ token: "key" }).isReady(), true);
  assert.equal(new MyMemoryProvider().isReady(), true);
  assert.equal(new LingvaProvider().isReady(), true);
  assert.equal(new LibreTranslateProvider().isReady(), true);

  assert.equal(new DeepLProvider({ token: "token" }).shouldFallback(new QuotaExceededError()), true);
  assert.equal(new DeepLProvider({ token: "token" }).shouldFallback(new GlossaryError()), false);
  assert.equal(new MicrosoftProvider({ token: "key" }).shouldFallback(new QuotaExceededError()), true);
  assert.equal(new MicrosoftProvider({ token: "key" }).shouldFallback(new TranslationError("boom")), false);
  assert.equal(new MyMemoryProvider().shouldFallback(new DailyLimitError()), true);
  assert.equal(new MyMemoryProvider().shouldFallback(new TranslationError("boom")), false);
});

test("orders the chain by priority and leaves out the disabled providers", () => {
  const chain = createProvider(
    settings({
      providerChain: true,
      deepLToken: "token",
      providers: preferences({
        mymemory: { enabled: true, priority: 3 },
        lingva: { enabled: false, priority: 2 },
        libretranslate: { enabled: true, priority: 4 },
        deepl: { enabled: true, priority: 1 },
      }),
    }),
  );

  assert.ok(chain instanceof ChainProvider);
  assert.deepEqual(
    chain.providers.map((provider) => provider.id),
    ["deepl", "mymemory", "libretranslate"],
  );
  assert.equal(chain.id, "deepl");
  assert.equal(chain.supportsNativeHtml, false);
  assert.equal(chain.maxChunkLength, 450);
});

test("leaves a provider without a key out of the chain", () => {
  const chain = createProvider(
    settings({
      providerChain: true,
      providers: preferences({
        mymemory: { enabled: true, priority: 2 },
        lingva: { enabled: false, priority: 3 },
        libretranslate: { enabled: false, priority: 4 },
        deepl: { enabled: true, priority: 1 },
      }),
    }),
  );

  assert.deepEqual(
    chain.providers.map((provider) => provider.id),
    ["mymemory"],
  );
});

test("keeps the provider list order when two providers share a priority", () => {
  const ordered = enabledProviders(
    settings({
      providers: preferences({
        mymemory: { enabled: true, priority: 5 },
        lingva: { enabled: true, priority: 5 },
        libretranslate: { enabled: false, priority: 1 },
        deepl: { enabled: true, priority: 5 },
      }),
    }),
  );

  assert.deepEqual(ordered, ["mymemory", "lingva", "deepl", "microsoft"]);
});

test("hands the request to the next provider when the quota is exhausted", async (t) => {
  const calls = [];
  stubFetch(t, async (url) => {
    calls.push(String(url));
    if (String(url).includes("deepl")) return new Response("", { status: 456 });
    return jsonResponse({ responseData: { translatedText: "Ciao" }, responseStatus: 200 });
  });

  const configured = settings({
    providerChain: true,
    deepLToken: "token",
    providers: preferences({
      mymemory: { enabled: true, priority: 2 },
      lingva: { enabled: false, priority: 3 },
      libretranslate: { enabled: false, priority: 4 },
      deepl: { enabled: true, priority: 1 },
    }),
  });

  resetExhaustedProviders();
  const chain = createProvider(configured);
  assert.equal(await chain.translate({ text: "Hello", targetLang: "IT" }), "Ciao");
  assert.equal(calls.length, 2);
  assert.match(calls[0], /deepl/u);
  assert.match(calls[1], /mymemory/u);

  assert.equal(await chain.translate({ text: "Hello again", targetLang: "IT" }), "Ciao");
  assert.equal(calls.length, 3, "the exhausted provider is skipped for the rest of the run");
  assert.match(calls[2], /mymemory/u);

  resetExhaustedProviders();
  assert.equal(await translatePlainText("Hello", configured), "Ciao");
  assert.equal(calls.length, 5);
  assert.match(calls[3], /deepl/u, "a new run asks the first provider again");
  assert.match(calls[4], /mymemory/u);
  resetExhaustedProviders();
});

test("stops the chain on a failure that belongs to the configuration", async (t) => {
  const calls = [];
  stubFetch(t, async (url) => {
    calls.push(String(url));
    return new Response("", { status: 400 });
  });

  const configured = settings({
    providerChain: true,
    deepLToken: "token",
    deepLGlossaryId: "def3a26b-3e84-45b3-84ae-0c0aaf3525f7",
    providers: preferences({
      mymemory: { enabled: true, priority: 2 },
      lingva: { enabled: false, priority: 3 },
      libretranslate: { enabled: false, priority: 4 },
      deepl: { enabled: true, priority: 1 },
    }),
  });

  resetExhaustedProviders();
  await assert.rejects(translatePlainText("Hello", configured), GlossaryError);
  assert.equal(calls.length, 1, "a rejected glossary is not hidden by another provider");
});

test("reports no provider when every provider is disabled", () => {
  const disabled = {
    mymemory: { enabled: false, priority: 1 },
    lingva: { enabled: false, priority: 2 },
    libretranslate: { enabled: false, priority: 3 },
    deepl: { enabled: false, priority: 4 },
    microsoft: { enabled: false, priority: 5 },
  };

  assert.throws(() => createProvider(settings({ providerChain: true, providers: disabled })), NoProviderEnabledError);
  assert.equal(hasUsableProvider(settings({ providerChain: true, providers: disabled })), false);
  assert.equal(hasUsableProvider(settings({ providers: disabled })), false);
  assert.equal(hasUsableProvider(settings({ providers: preferences() })), true);
});

test("counts only the selected provider while the chain is off", () => {
  const configured = settings({
    provider: "deepl",
    providers: preferences({ deepl: { enabled: true, priority: 1 } }),
  });

  assert.equal(hasUsableProvider(configured), false, "DeepL has no key");
  assert.equal(hasUsableProvider({ ...configured, deepLToken: "token" }), true);
  assert.equal(
    hasUsableProvider({ ...configured, providers: preferences({ deepl: { enabled: false, priority: 1 } }) }),
    false,
    "a disabled provider is not used even when it is the selected one",
  );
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
