import assert from "node:assert/strict";
import test from "node:test";
import { DEEPL_PROXY_URL, translateText } from "../src/scripts/features/translation/deepl-client.ts";
import {
  GlossaryError,
  InvalidTokenError,
  ProviderUnavailableError,
  QuotaExceededError,
  TooManyRequestsError,
  TranslationError,
} from "../src/scripts/features/translation/errors.ts";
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
