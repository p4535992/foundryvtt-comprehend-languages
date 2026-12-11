/**
 * Send the requests of the translation providers and report a blocked one.
 * @module
 */

import { ProviderUnavailableError } from "./errors.ts";

/**
 * Send one request, mapping a rejected `fetch` to a typed provider failure.
 * A browser rejects the promise instead of answering when the request is
 * blocked by CORS, when the machine is offline, when the endpoint does not
 * answer, or when a proxy in front of it is down. The raw rejection only says
 * `Failed to fetch`, so it is reported as an unreachable provider instead.
 * @param provider Provider name reported in the failure.
 * @param url Request URL.
 * @param init Request options.
 */
export async function fetchOrUnavailable(provider: string, url: string, init?: RequestInit) {
  try {
    return await fetch(url, init);
  } catch (error) {
    throw new ProviderUnavailableError(provider, { cause: error });
  }
}
