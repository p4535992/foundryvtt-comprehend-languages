import assert from "node:assert/strict";
import test from "node:test";
import {
  redirectDocumentLinks,
  renderedTranslationLanguage,
} from "../src/scripts/features/translation/link-redirect.ts";
import {
  documentKey,
  pageIdOf,
  pruneTranslationMap,
  recordTranslation,
  resolveTranslation,
  translationLanguageOf,
} from "../src/scripts/features/translation/translation-map.ts";

const ENTRY = "JournalEntry.aaaaaaaaaaaaaaaa";
const PAGE_ID = "bbbbbbbbbbbbbbbb";
const PAGE = `${ENTRY}.JournalEntryPage.${PAGE_ID}`;
const TRANSLATED_ENTRY = "JournalEntry.cccccccccccccccc";
const TRANSLATED_PAGE_ID = "dddddddddddddddd";
const TRANSLATED_PAGE = `${TRANSLATED_ENTRY}.JournalEntryPage.${TRANSLATED_PAGE_ID}`;
const ITEM = "Item.ffffffffffffffff";
const TRANSLATED_ITEM = "Item.1111111111111111";

function worldMap() {
  return {
    [ENTRY]: {
      DE: { uuid: TRANSLATED_ENTRY, pages: { [PAGE_ID]: TRANSLATED_PAGE_ID } },
      IT: { uuid: "JournalEntry.eeeeeeeeeeeeeeee" },
    },
    [ITEM]: { DE: { uuid: TRANSLATED_ITEM } },
  };
}

function fakeElement(...uuids) {
  const links = uuids.map((uuid) => ({ dataset: { uuid } }));
  return { element: { querySelectorAll: () => links }, links };
}

function stubDocumentLookup(t, existing) {
  const previous = globalThis.foundry;
  globalThis.foundry = { utils: { fromUuidSync: (uuid) => (existing.includes(uuid) ? { uuid } : null) } };
  t.after(() => {
    globalThis.foundry = previous;
  });
}

test("keys the map with the document of a journal page", () => {
  assert.equal(documentKey(ENTRY), ENTRY);
  assert.equal(documentKey(PAGE), ENTRY);
  assert.equal(documentKey(ITEM), ITEM);
  assert.equal(documentKey("Compendium.dnd5e.monsters.Actor.goblin"), null);
  assert.equal(documentKey("JournalEntry"), null);
});

test("reads the page id of a journal page only", () => {
  assert.equal(pageIdOf(PAGE), PAGE_ID);
  assert.equal(pageIdOf(ENTRY), null);
  assert.equal(pageIdOf(ITEM), null);
});

test("resolves a document link to its translation", () => {
  assert.equal(resolveTranslation(worldMap(), ENTRY, "DE"), TRANSLATED_ENTRY);
  assert.equal(resolveTranslation(worldMap(), ITEM, "DE"), TRANSLATED_ITEM);
});

test("resolves a journal page link to the translated page", () => {
  assert.equal(resolveTranslation(worldMap(), PAGE, "DE"), TRANSLATED_PAGE);
});

test("falls back to the translated entry when the page is not paired", () => {
  const map = { [ENTRY]: { DE: { uuid: TRANSLATED_ENTRY } } };
  assert.equal(resolveTranslation(map, PAGE, "DE"), TRANSLATED_ENTRY);
});

test("keeps the link on the original without a translation of the language", () => {
  assert.equal(resolveTranslation(worldMap(), ENTRY, "FR"), null);
  assert.equal(resolveTranslation(worldMap(), "JournalEntry.9999999999999999", "DE"), null);
  assert.equal(resolveTranslation(worldMap(), "Compendium.dnd5e.monsters.Actor.goblin", "DE"), null);
});

test("records a translation without changing the previous map", () => {
  const map = worldMap();
  const recorded = recordTranslation(map, ENTRY, "FR", { uuid: "JournalEntry.2222222222222222" });
  assert.equal(recorded[ENTRY].FR.uuid, "JournalEntry.2222222222222222");
  assert.equal(recorded[ENTRY].DE.uuid, TRANSLATED_ENTRY);
  assert.equal(map[ENTRY].FR, undefined);
});

test("replaces the translation of the same language", () => {
  const recorded = recordTranslation(worldMap(), ENTRY, "DE", { uuid: "JournalEntry.3333333333333333" });
  assert.equal(recorded[ENTRY].DE.uuid, "JournalEntry.3333333333333333");
  assert.equal(recorded[ENTRY].DE.pages, undefined);
});

test("ignores a document the module does not translate", () => {
  const map = worldMap();
  assert.equal(recordTranslation(map, "Compendium.dnd5e.monsters.Actor.goblin", "DE", { uuid: "Actor.x" }), map);
});

test("drops a deleted original and the copies that point to a deleted document", () => {
  const pruned = pruneTranslationMap(worldMap(), TRANSLATED_ENTRY);
  assert.equal(pruned[ENTRY].DE, undefined);
  assert.equal(pruned[ENTRY].IT.uuid, "JournalEntry.eeeeeeeeeeeeeeee");
  assert.equal(pruned[ITEM].DE.uuid, TRANSLATED_ITEM);

  const withoutOriginal = pruneTranslationMap(worldMap(), ENTRY);
  assert.equal(withoutOriginal[ENTRY], undefined);
  assert.equal(withoutOriginal[ITEM].DE.uuid, TRANSLATED_ITEM);
});

test("drops a deleted page from the page pairs", () => {
  const pruned = pruneTranslationMap(worldMap(), TRANSLATED_PAGE);
  assert.deepEqual(pruned[ENTRY].DE.pages, {});
  assert.equal(pruned[ENTRY].DE.uuid, TRANSLATED_ENTRY);
});

test("keeps the map when the deleted document was not recorded", () => {
  const map = worldMap();
  assert.equal(pruneTranslationMap(map, "JournalEntry.9999999999999999"), map);
});

test("redirects only the links that have a translation in the world", (t) => {
  stubDocumentLookup(t, [TRANSLATED_ENTRY]);
  const { element, links } = fakeElement(ENTRY, ITEM, "JournalEntry.9999999999999999");
  assert.equal(redirectDocumentLinks(element, "DE", worldMap()), 1);
  assert.equal(links[0].dataset.uuid, TRANSLATED_ENTRY);
  assert.equal(links[1].dataset.uuid, ITEM);
  assert.equal(links[2].dataset.uuid, "JournalEntry.9999999999999999");
});

test("redirects a journal page link to the translated page", (t) => {
  stubDocumentLookup(t, [TRANSLATED_PAGE]);
  const { element, links } = fakeElement(PAGE);
  assert.equal(redirectDocumentLinks(element, "DE", worldMap()), 1);
  assert.equal(links[0].dataset.uuid, TRANSLATED_PAGE);
});

test("leaves the links untouched without a translation of the language", (t) => {
  stubDocumentLookup(t, [TRANSLATED_ENTRY]);
  const { element, links } = fakeElement(ENTRY);
  assert.equal(redirectDocumentLinks(element, "FR", worldMap()), 0);
  assert.equal(links[0].dataset.uuid, ENTRY);
});

test("ignores an element without links", () => {
  assert.equal(redirectDocumentLinks(null, "DE", worldMap()), 0);
  assert.equal(redirectDocumentLinks({}, "DE", worldMap()), 0);
});

test("reads the language of a recorded copy", () => {
  assert.equal(translationLanguageOf(worldMap(), TRANSLATED_ENTRY), "DE");
  assert.equal(translationLanguageOf(worldMap(), TRANSLATED_PAGE), "DE");
  assert.equal(translationLanguageOf(worldMap(), TRANSLATED_ITEM), "DE");
  assert.equal(translationLanguageOf(worldMap(), ENTRY), null);
  assert.equal(translationLanguageOf(worldMap(), "JournalEntry.9999999999999999"), null);
  assert.equal(translationLanguageOf(worldMap(), "Compendium.dnd5e.monsters.Actor.goblin"), null);
});

test("resolves the links of a copy in the language of the copy", () => {
  const map = worldMap();
  assert.equal(renderedTranslationLanguage({ document: { uuid: TRANSLATED_ENTRY } }, map, "IT"), "DE");
  assert.equal(renderedTranslationLanguage({ document: { uuid: ENTRY } }, map, "IT"), "IT");
  assert.equal(renderedTranslationLanguage({ document: { uuid: PAGE } }, map, "IT"), "IT");
  assert.equal(renderedTranslationLanguage(null, map, "IT"), "IT");
  assert.equal(renderedTranslationLanguage({}, map, "IT"), "IT");
  assert.equal(renderedTranslationLanguage({ document: null }, map, "IT"), "IT");
});

test("opens the copies of the language of the rendered document", (t) => {
  stubDocumentLookup(t, [TRANSLATED_ENTRY, TRANSLATED_ITEM]);
  const map = {
    [ENTRY]: { EN: { uuid: TRANSLATED_ENTRY } },
    [ITEM]: { EN: { uuid: TRANSLATED_ITEM }, DE: { uuid: "Item.3333333333333333" } },
  };
  const english = { document: { uuid: TRANSLATED_ENTRY } };
  const { element, links } = fakeElement(ITEM);
  assert.equal(redirectDocumentLinks(element, renderedTranslationLanguage(english, map, "DE"), map), 1);
  assert.equal(links[0].dataset.uuid, TRANSLATED_ITEM);
});

test("keeps a link on the original when the language of the copy has no translation", (t) => {
  stubDocumentLookup(t, [TRANSLATED_ITEM]);
  const map = { [ENTRY]: { EN: { uuid: TRANSLATED_ENTRY } }, [ITEM]: { DE: { uuid: TRANSLATED_ITEM } } };
  const english = { document: { uuid: TRANSLATED_ENTRY } };
  const { element, links } = fakeElement(ITEM);
  assert.equal(redirectDocumentLinks(element, renderedTranslationLanguage(english, map, "DE"), map), 0);
  assert.equal(links[0].dataset.uuid, ITEM);
});
