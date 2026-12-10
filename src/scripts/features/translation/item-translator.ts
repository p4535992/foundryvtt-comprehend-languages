/**
 * Translate the description of an item, either in place or into a new item.
 * @module
 */

import { translationKey } from "../../constants.ts";
import { logger } from "../../logger.ts";
import { translateHtml } from "./deepl-client.ts";
import { describeTranslationError, showErrorDialog, showTokenMissingDialog } from "./dialogs.ts";
import { determineFolder } from "./folders.ts";
import { determineNewName } from "./naming.ts";
import { readTranslationSettings, type TranslationSettings } from "./settings.ts";
import type { Translator } from "./translator.ts";

/** Description paths used by the supported game systems, most specific first. */
const DESCRIPTION_PATHS = ["system.description.value", "system.description"] as const;

interface ItemDescription {
  path: (typeof DESCRIPTION_PATHS)[number];
  value: string;
}

function readDescription(item: Item): ItemDescription | null {
  for (const path of DESCRIPTION_PATHS) {
    const value = foundry.utils.getProperty(item, path);
    if (typeof value === "string" && value.trim().length > 0) return { path, value };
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
      ui.notifications?.info(
        game.i18n.format(translationKey("Translation.Notifications.NothingToTranslate"), {
          document: documentToTranslate.name,
        }),
      );
      return;
    }
    const settings = readTranslationSettings();
    if (!settings.token) {
      showTokenMissingDialog();
      return;
    }
    try {
      if (settings.inPlace) await this.translateInPlace(documentToTranslate, description, settings);
      else await this.translateToNewItem(documentToTranslate, description, settings);
    } catch (error) {
      logger.error("Translating an item failed.", error);
      showErrorDialog(describeTranslationError(error));
    }
  }

  private async translateInPlace(item: Item, description: ItemDescription, settings: TranslationSettings) {
    const translation = await translateHtml(
      description.value,
      settings.token,
      settings.targetLanguage,
      settings.formality,
    );
    await this.updateDescription(item, description.path, translation);
  }

  private async translateToNewItem(item: Item, description: ItemDescription, settings: TranslationSettings) {
    const folder = await determineFolder(item, settings.targetLanguage, settings.separateFolder);
    const name = await determineNewName(item);
    const translation = await translateHtml(
      description.value,
      settings.token,
      settings.targetLanguage,
      settings.formality,
    );
    const source = itemCreateSource(item);
    const created = await Item.createDocuments([{ ...source, name, folder: folder?.id ?? null }]);
    const translated = created[0];
    if (!translated) throw new Error("Foundry did not create the translated item.");
    await this.updateDescription(translated, description.path, translation);
    logger.info(`Created the translated item ${translated.name}.`);
  }

  private async updateDescription(item: Item, path: ItemDescription["path"], translation: string) {
    if (path === "system.description.value") {
      await item.update({ system: { description: { value: translation } } });
    } else {
      await item.update({ system: { description: translation } });
    }
  }
}
