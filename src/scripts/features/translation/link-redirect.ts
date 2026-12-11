/**
 * Open the translated copy of a document from a link, without changing the
 * stored content of the original.
 * @module
 */

import { logger } from "../../logger.ts";
import { readTranslationSettings } from "./settings.ts";
import { forgetTranslation, readTranslationMap, resolveTranslation, type TranslationMap } from "./translation-map.ts";

/** Selector of the document links Foundry renders in a sheet, a chat message, or an editor. */
const LINK_SELECTOR = "a[data-link][data-uuid]";

/** Hooks called when a document the module can translate is deleted. */
const DELETED_DOCUMENT_HOOKS = Object.freeze([
  "deleteJournalEntry",
  "deleteJournalEntryPage",
  "deleteItem",
  "deleteActor",
]);

/** Minimal shape of a rendered document link, so the pass also runs on a fragment. */
interface DocumentLink {
  dataset?: { uuid?: string };
}

/**
 * Whether the document a UUID points to is still in the world.
 * @param uuid UUID to look up.
 */
function documentExists(uuid: string) {
  try {
    return Boolean(foundry.utils.fromUuidSync(uuid));
  } catch {
    return false;
  }
}

/**
 * Point the document links of a rendered element to the translations of one language.
 * @param element Element rendered by Foundry, such as the content of a sheet.
 * @param language Target language of the translation.
 * @param map Translations of the world.
 * @returns Number of links that now open a translated document.
 */
export function redirectDocumentLinks(element: unknown, language: string, map: TranslationMap) {
  const links = (element as ParentNode | null)?.querySelectorAll?.(LINK_SELECTOR);
  if (!links) return 0;
  let redirected = 0;
  for (const node of links) {
    const link = node as unknown as DocumentLink;
    const dataset = link.dataset;
    const uuid = dataset?.uuid;
    if (!dataset || !uuid) continue;
    const translation = resolveTranslation(map, uuid, language);
    if (!translation || translation === uuid || !documentExists(translation)) continue;
    dataset.uuid = translation;
    redirected += 1;
  }
  return redirected;
}

/**
 * Redirect the links of a rendered element with the settings of the world.
 * @param element Element rendered by Foundry.
 */
function redirectRenderedLinks(element: unknown) {
  const settings = readTranslationSettings();
  if (!settings.linkRedirect) return;
  const redirected = redirectDocumentLinks(element, settings.targetLanguage, readTranslationMap());
  if (redirected > 0) {
    logger.debug(`Pointed ${redirected} document link(s) to the ${settings.targetLanguage} translation.`);
  }
}

/**
 * Forget a deleted document, so the links to it fall back to the original.
 * @param document Deleted document.
 */
function forgetDeletedDocument(document: { uuid?: string }) {
  if (!document.uuid) return;
  void forgetTranslation(document.uuid).catch((error: unknown) => {
    logger.warn("Removing a deleted document from the translation map failed.", error);
  });
}

/**
 * Point the document links of every rendered application and chat message to the
 * translated copies of the target language, and keep the map free of deleted
 * documents. The stored content keeps its original links, so removing the module
 * restores them.
 */
export function registerLinkRedirect() {
  Hooks.on("renderApplicationV2", (_application: unknown, element: unknown) => redirectRenderedLinks(element));
  Hooks.on("renderChatMessageHTML", (_message: unknown, element: unknown) => redirectRenderedLinks(element));
  for (const hook of DELETED_DOCUMENT_HOOKS) Hooks.on(hook, forgetDeletedDocument);
}
