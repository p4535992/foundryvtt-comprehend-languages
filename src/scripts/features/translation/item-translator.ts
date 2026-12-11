/**
 * Translate the description of an item, either in place or into a new item.
 * @module
 */

import { logger } from "../../logger.ts";
import { hasTranslatableText } from "./html-text.ts";
import { determineFolder } from "./folders.ts";
import { determineNewName } from "./naming.ts";
import type { TranslationSettings } from "./settings.ts";
import { rememberTranslation } from "./translation-map.ts";
import { notifyNothingToTranslate, runTranslation, translateWithSettings } from "./translation-run.ts";
import type { Translator } from "./translator.ts";

/** Description paths used by the supported game systems, most specific first. */
const DESCRIPTION_PATHS = ["system.description.value", "system.description"] as const;

/** Description path and its current text. */
interface ItemDescription {
  path: (typeof DESCRIPTION_PATHS)[number];
  value: string;
}

function readDescription(item: Item): ItemDescription | null {
  for (const path of DESCRIPTION_PATHS) {
    const value = foundry.utils.getProperty(item, path);
    if (typeof value === "string" && hasTranslatableText(value)) return { path, value };
  }
  return null;
}

/** Copy an item source without the fields that identify the original document. */
function itemCreateSource(item: Item) {
  const source: Partial<Item["_source"]> = foundry.utils.deepClone(item.toObject());
  delete source._id;
  delete source._stats;
  return source;
}

/** Translate the item opened in a sheet. */
export class ItemTranslator implements Translator<Item> {
  /** Translate the item description, reporting failures in a dialog. */
  async translateButton(documentToTranslate: Item): Promise<void> {
    const description = readDescription(documentToTranslate);
    if (!description) {
      notifyNothingToTranslate(documentToTranslate.name);
      return;
    }
    await runTranslation("Translating an item failed.", async (settings) => {
      if (settings.inPlace) await this.translateInPlace(documentToTranslate, description, settings);
      else await this.translateToNewItem(documentToTranslate, description, settings);
    });
  }

  private async translateInPlace(item: Item, description: ItemDescription, settings: TranslationSettings) {
    const translation = await translateWithSettings(description.value, settings);
    await this.updateDescription(item, description.path, translation);
  }

  private async translateToNewItem(item: Item, description: ItemDescription, settings: TranslationSettings) {
    const folder = await determineFolder(item, settings);
    const name = await determineNewName(item, settings);
    const translation = await translateWithSettings(description.value, settings);
    const source = itemCreateSource(item);
    const created = await Item.createDocuments([{ ...source, name, folder: folder?.id ?? null }]);
    const translated = created[0];
    if (!translated) throw new Error("Foundry did not create the translated item.");
    await this.updateDescription(translated, description.path, translation);
    logger.info(`Created the translated item ${translated.name}.`);
    await rememberTranslation(item, translated, settings.targetLanguage);
  }

  private async updateDescription(item: Item, path: ItemDescription["path"], translation: string) {
    if (path === "system.description.value") {
      await item.update({ system: { description: { value: translation } } });
    } else {
      await item.update({ system: { description: translation } });
    }
  }
}
