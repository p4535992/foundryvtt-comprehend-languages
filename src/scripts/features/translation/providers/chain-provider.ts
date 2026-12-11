/**
 * Translate with the first engine of a chain that answers.
 * @module
 */

import { NoProviderEnabledError } from "../errors.ts";
import {
  isExhaustedError,
  isFallbackError,
  type ProviderId,
  type TranslateRequest,
  type TranslationProvider,
} from "./provider.ts";

/**
 * Engines that already reported a definitive failure in the current run.
 * The set is shared by the chains of one run, so a journal with many pages does
 * not wait for the same exhausted engine on every page.
 */
const exhaustedProviders = new Set<ProviderId>();

/** Forget the engines that failed in the previous run. */
export function resetExhaustedProviders() {
  exhaustedProviders.clear();
}

/**
 * Ordered engines used one after the other.
 * An engine that is not configured is skipped, and a failure that belongs to
 * the engine hands the request to the next one.
 */
export class ChainProvider implements TranslationProvider {
  /** Identifier of the engine that answers first. */
  readonly id: ProviderId;
  /** Whether every engine of the chain accepts an HTML fragment. */
  readonly supportsNativeHtml: boolean;
  /** Longest text accepted by every engine of the chain, in characters. */
  readonly maxChunkLength: number;
  /** Engines of the chain, in the order they are tried. */
  readonly providers: readonly TranslationProvider[];

  /**
   * Create the chain.
   * @param providers Engines to try, in order.
   */
  constructor(providers: readonly TranslationProvider[]) {
    if (providers.length === 0) throw new NoProviderEnabledError();
    this.providers = providers;
    this.id = providers[0].id;
    this.supportsNativeHtml = providers.every((provider) => provider.supportsNativeHtml);
    this.maxChunkLength = Math.min(...providers.map((provider) => provider.maxChunkLength));
  }

  /** Report whether at least one engine of the chain can still receive a request. */
  isReady() {
    return this.providers.some((provider) => provider.isReady() && !exhaustedProviders.has(provider.id));
  }

  /**
   * Report whether a failure of the chain hands the request to another engine.
   * Nothing follows the chain, so the answer only mirrors the provider contract.
   * @param error Failure raised by the request.
   */
  shouldFallback(error: unknown) {
    return isFallbackError(error);
  }

  /**
   * Translate one request with the first engine that answers.
   * @param request Text, languages, and format of the request.
   */
  async translate(request: TranslateRequest): Promise<string> {
    let lastError: unknown;
    for (const provider of this.providers) {
      if (exhaustedProviders.has(provider.id) || !provider.isReady()) continue;
      try {
        return await provider.translate(request);
      } catch (error) {
        if (!provider.shouldFallback(error)) throw error;
        if (isExhaustedError(error)) exhaustedProviders.add(provider.id);
        lastError = error;
      }
    }
    throw lastError ?? new NoProviderEnabledError();
  }
}
