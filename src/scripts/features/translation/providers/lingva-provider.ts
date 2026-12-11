/**
 * Translate with a public Lingva instance, falling back to the next one.
 * @module
 */

import { ProviderUnavailableError, TranslationError } from "../errors.ts";
import { isFallbackError, type TranslateRequest, type TranslationProvider } from "./provider.ts";

/** Instances used when the setting is empty. */
export const LINGVA_DEFAULT_INSTANCES = Object.freeze(["https://lingva.ml", "https://translate.plausibility.cloud"]);
/** Longest text sent in one Lingva request, in characters. */
export const LINGVA_MAX_CHUNK = 1000;
/** Time allowed to one instance before the next one is tried, in milliseconds. */
export const LINGVA_TIMEOUT_MS = 8000;

/** Response body returned by a Lingva instance. */
interface LingvaResponse {
  translation?: string;
}

/** Remove the trailing slashes of a configured base URL. */
function trimInstance(instance: string) {
  return instance.trim().replace(/\/+$/u, "");
}

/**
 * Lingva translation engine.
 * It accepts plain text only, so the pipeline translates the text nodes of an
 * HTML fragment instead of the markup.
 */
export class LingvaProvider implements TranslationProvider {
  readonly id = "lingva" as const;
  readonly supportsNativeHtml = false;
  readonly maxChunkLength = LINGVA_MAX_CHUNK;
  #instances: string[];

  /**
   * Create the engine.
   * @param options Ordered base URLs tried until one answers.
   */
  constructor({ instances = [] }: { instances?: readonly string[] } = {}) {
    const configured = instances.map(trimInstance).filter((instance) => instance.length > 0);
    this.#instances = configured.length > 0 ? configured : [...LINGVA_DEFAULT_INSTANCES];
  }

  /** The instance list always has a value, because the defaults replace an empty setting. */
  isReady() {
    return this.#instances.length > 0;
  }

  /**
   * Report whether a failure hands the request to the next engine.
   * @param error Failure raised by the request.
   */
  shouldFallback(error: unknown) {
    return isFallbackError(error);
  }

  /**
   * Translate one request.
   * @param request Text and languages of the request.
   */
  async translate(request: TranslateRequest): Promise<string> {
    const source = request.sourceLang && request.sourceLang !== "auto" ? request.sourceLang : "auto";
    const path = `/api/v1/${encodeURIComponent(source)}/${encodeURIComponent(request.targetLang)}/${encodeURIComponent(request.text)}`;
    let lastError: unknown;

    for (const instance of this.#instances) {
      try {
        const response = await fetch(`${instance}${path}`, { signal: AbortSignal.timeout(LINGVA_TIMEOUT_MS) });
        if (!response.ok) {
          lastError = new TranslationError(
            `The Lingva instance ${instance} answered with the status ${response.status}.`,
          );
          continue;
        }
        const body = (await response.json()) as LingvaResponse;
        if (typeof body.translation !== "string" || !body.translation.trim()) {
          lastError = new TranslationError(`The Lingva instance ${instance} did not contain a translation.`);
          continue;
        }
        return body.translation;
      } catch (error) {
        lastError = error;
      }
    }
    throw new ProviderUnavailableError("Lingva", { cause: lastError });
  }
}
