/**
 * Protect the Foundry syntax a translator must not rewrite, and translate the
 * text nodes of an HTML fragment without touching its markup.
 * @module
 */

import { TranslationError } from "./errors.ts";

/** Document link types Foundry still accepts in the legacy `@Type[...]` form. */
const LEGACY_LINK_TYPES = [
  "Actor",
  "Item",
  "JournalEntry",
  "JournalEntryPage",
  "Scene",
  "RollTable",
  "Macro",
  "Playlist",
  "Cards",
  "Compendium",
  "Folder",
  "TableResult",
] as const;

/**
 * Foundry expressions replaced by a neutral placeholder before a translation:
 * document links with and without a label, and inline rolls or chat commands.
 */
const FOUNDRY_SYNTAX = new RegExp(
  [
    String.raw`@UUID\[[^\]\n]*\](?:\{[^}\n]*\})?`,
    String.raw`@(?:${LEGACY_LINK_TYPES.join("|")})\[[^\]\n]*\](?:\{[^}\n]*\})?`,
    String.raw`\[\[[\s\S]{0,400}?\]\]+`,
  ].join("|"),
  "gu",
);

/**
 * Placeholder restored after a translation. Translators may insert spaces
 * around it, so the pattern tolerates them and ignores the letter case.
 */
const PLACEHOLDER = /__\s*FVTT\s*_?\s*(\d+)\s*__/giu;

/** Elements whose text is never translated. */
export const SKIPPED_TEXT_SELECTORS = ["script", "style", "code", "pre", ".inline-roll", "[data-formula]"] as const;

/** HTML fragment with its Foundry expressions replaced by placeholders. */
export interface ProtectedText {
  /** Fragment that can be sent to a translator. */
  text: string;
  /** Original expressions, in placeholder order. */
  tokens: string[];
}

/** Result of restoring the Foundry expressions of a translated fragment. */
export interface RestoredText {
  /** Fragment with the original expressions back in place. */
  text: string;
  /** Indexes of the expressions the translator dropped. */
  missing: number[];
}

/**
 * Replace every Foundry expression with a placeholder the translator keeps.
 * @param input HTML fragment or text to protect.
 */
export function protectFoundrySyntax(input: string): ProtectedText {
  const tokens: string[] = [];
  const text = input.replace(FOUNDRY_SYNTAX, (match) => {
    const placeholder = `__FVTT_${tokens.length}__`;
    tokens.push(match);
    return placeholder;
  });
  return { text, tokens };
}

/**
 * Put the original Foundry expressions back into a translated fragment.
 * @param input Translated fragment with placeholders.
 * @param tokens Expressions returned by {@link protectFoundrySyntax}.
 */
export function restoreFoundrySyntax(input: string, tokens: readonly string[]): RestoredText {
  const restored = new Set<number>();
  const text = input.replace(PLACEHOLDER, (match, index: string) => {
    const position = Number(index);
    const token = tokens[position];
    if (typeof token !== "string") return match;
    restored.add(position);
    return token;
  });
  const missing = tokens.map((_token, index) => index).filter((index) => !restored.has(index));
  return { text, missing };
}

/**
 * Report whether a text node sits inside an element that must not be translated.
 * @param node Text node to inspect.
 */
function isSkipped(node: Text) {
  for (let element = node.parentElement; element; element = element.parentElement) {
    if (SKIPPED_TEXT_SELECTORS.some((selector) => element.matches(selector))) return true;
  }
  return false;
}

/**
 * Translate the text nodes of an HTML fragment, leaving every tag, class, and
 * attribute in place. The whitespace around a text node is kept, because the
 * inline markup of the Foundry editor depends on it.
 * @param html HTML fragment to translate.
 * @param translate Translation of one text node.
 */
export async function translateHtmlTextNodes(
  html: string,
  translate: (text: string) => Promise<string>,
): Promise<string> {
  if (typeof DOMParser === "undefined") {
    throw new TranslationError("Translating an HTML fragment requires a browser document.");
  }

  const parsed = new DOMParser().parseFromString(html, "text/html");
  const walker = parsed.createTreeWalker(parsed.body, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) {
    if (walker.currentNode instanceof Text) nodes.push(walker.currentNode);
  }

  for (const node of nodes) {
    if (isSkipped(node)) continue;
    const value = node.nodeValue ?? "";
    const leading = /^\s*/u.exec(value)?.[0] ?? "";
    const trailing = /\s*$/u.exec(value)?.[0] ?? "";
    const core = value.slice(leading.length, value.length - trailing.length);
    if (!core) continue;
    node.nodeValue = `${leading}${await translate(core)}${trailing}`;
  }
  return parsed.body.innerHTML;
}
