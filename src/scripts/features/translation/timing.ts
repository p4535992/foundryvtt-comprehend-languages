/**
 * Waiting primitive shared by the translation feature.
 * @module
 */

/**
 * Wait for the given number of milliseconds.
 * @param milliseconds Delay length.
 */
export function delay(milliseconds: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, milliseconds));
}
