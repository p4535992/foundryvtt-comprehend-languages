/**
 * Translate the biography of an actor, either in place or into a new actor.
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

/** Biography paths used by the supported game systems, most specific first. */
const BIOGRAPHY_PATHS = [
  "system.details.biography.value",
  "system.details.biography",
  "system.details.publicNotes",
  "system.biography.value",
  "system.biography",
  "system.description.value",
  "system.description",
] as const;

/** Biography path and its current text. */
interface ActorBiography {
  path: (typeof BIOGRAPHY_PATHS)[number];
  value: string;
}

function readBiography(actor: Actor): ActorBiography | null {
  for (const path of BIOGRAPHY_PATHS) {
    const value = foundry.utils.getProperty(actor, path);
    if (typeof value === "string" && hasTranslatableText(value)) return { path, value };
  }
  return null;
}

/** Copy an actor source without the fields that identify the original document. */
function actorCreateSource(actor: Actor) {
  const source: Partial<Actor["_source"]> = foundry.utils.deepClone(actor.toObject());
  delete source._id;
  delete source._stats;
  return source;
}

/** Translate the actor opened in a sheet. */
export class ActorTranslator implements Translator<Actor> {
  /**
   * Translate the actor biography, without touching the UI.
   * @param documentToTranslate Actor to translate.
   * @param settings Preferences of the translation run.
   * @returns The translated actor, or null when the biography has no text.
   */
  async translate(documentToTranslate: Actor, settings: TranslationSettings): Promise<Actor | null> {
    const biography = readBiography(documentToTranslate);
    if (!biography) return null;
    if (settings.inPlace) {
      await this.translateInPlace(documentToTranslate, biography, settings);
      return documentToTranslate;
    }
    return this.translateToNewActor(documentToTranslate, biography, settings);
  }

  /** Translate the actor biography, reporting failures in a dialog. */
  async translateButton(documentToTranslate: Actor): Promise<void> {
    if (!readBiography(documentToTranslate)) {
      notifyNothingToTranslate(documentToTranslate.name);
      return;
    }
    await runTranslation("Translating an actor failed.", async (settings) => {
      await this.translate(documentToTranslate, settings);
    });
  }

  private async translateInPlace(actor: Actor, biography: ActorBiography, settings: TranslationSettings) {
    const translation = await translateWithSettings(biography.value, settings);
    await this.updateBiography(actor, biography.path, translation);
  }

  private async translateToNewActor(actor: Actor, biography: ActorBiography, settings: TranslationSettings) {
    const folder = await determineFolder(actor, settings);
    const name = await determineNewName(actor, settings);
    const translation = await translateWithSettings(biography.value, settings);
    const source = actorCreateSource(actor);
    const created = await Actor.createDocuments([{ ...source, name, folder: folder?.id ?? null }]);
    const translated = created[0];
    if (!translated) throw new Error("Foundry did not create the translated actor.");
    await this.updateBiography(translated, biography.path, translation);
    logger.info(`Created the translated actor ${translated.name}.`);
    await rememberTranslation(actor, translated, settings.targetLanguage);
    return translated;
  }

  private async updateBiography(actor: Actor, path: ActorBiography["path"], translation: string) {
    // The biography path differs per game system, so the update is built from the path itself.
    await actor.update(foundry.utils.expandObject({ [path]: translation }));
  }
}
