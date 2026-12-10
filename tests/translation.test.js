import assert from "node:assert/strict";
import test from "node:test";
import {
  convertLegacyLinks,
  hasTranslatableText,
  splitAtParagraphs,
  splitHtml,
  translateHtml,
  translateText,
} from "../src/scripts/features/translation/deepl-client.ts";
import {
  InvalidTokenError,
  QuotaExceededError,
  TooManyRequestsError,
  TranslationError,
} from "../src/scripts/features/translation/errors.ts";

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

test("rewrites legacy document links into the UUID syntax", () => {
  const converted = convertLegacyLinks("@Actor[abc]{Name} @JournalEntry[def] @Compendium[pack.item]");
  assert.equal(converted, "@UUID[Actor.abc]{Name} @UUID[JournalEntry.def] @UUID[Compendium.pack.item]");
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
});

test("sends the requested formality", async (t) => {
  let request;
  stubFetch(t, async (url) => {
    request = String(url);
    return jsonResponse({ translations: [{ text: "Test" }] });
  });

  await translateText("Hello", "token", "IT", "prefer_less");
  assert.equal(new URL(request).searchParams.get("formality"), "prefer_less");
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

test("reports a rate-limited response as a typed error", async (t) => {
  stubFetch(t, async () => new Response("", { status: 429 }));
  await assert.rejects(translateText(" ", "token", "DE"), (error) => error instanceof TooManyRequestsError);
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

test("translates a long HTML document one paragraph at a time", async (t) => {
  const texts = [];
  stubFetch(t, async (url) => {
    texts.push(new URL(String(url)).searchParams.get("text"));
    return jsonResponse({ translations: [{ text: `<p>t${texts.length}</p>` }] });
  });

  assert.equal(await translateHtml("<p>A</p><p>B</p>", "token", "DE"), "<p>t1</p><p>t2</p>");
  assert.deepEqual(texts, ["<p>A</p>", "<p>B</p>"]);
});

test("keeps fragments without text and does not request them", async (t) => {
  const texts = [];
  stubFetch(t, async (url) => {
    texts.push(new URL(String(url)).searchParams.get("text"));
    return jsonResponse({ translations: [{ text: "<p>t</p>" }] });
  });

  assert.equal(await translateHtml("<p></p><p>B</p>", "token", "DE"), "<p></p><p>t</p>");
  assert.deepEqual(texts, ["<p>B</p>"]);
});

test("reports whether an HTML fragment carries text", () => {
  assert.equal(hasTranslatableText("<p>Hello</p>"), true);
  assert.equal(hasTranslatableText("Hello"), true);
  assert.equal(hasTranslatableText("Hello <br>"), true);
  assert.equal(hasTranslatableText("<p></p>"), false);
  assert.equal(hasTranslatableText("<p> </p><br>"), false);
  assert.equal(hasTranslatableText(""), false);
});

test("retries a rate-limited paragraph before failing", async (t) => {
  let calls = 0;
  stubFetch(t, async () => {
    calls += 1;
    if (calls === 1) return new Response("", { status: 429 });
    return jsonResponse({ translations: [{ text: "ok" }] });
  });

  assert.equal(await translateHtml("<p>x</p>", "token", "DE"), "ok");
  assert.equal(calls, 2);
});
