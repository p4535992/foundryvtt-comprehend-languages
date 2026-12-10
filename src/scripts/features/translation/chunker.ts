/**
 * Split long texts into requests a translation provider accepts.
 * @module
 */

/** Boundaries tried before cutting a text, most significant first. */
const BOUNDARIES = [/\n\n/gu, /\n/gu, /[.!?]["'”’)]*\s/gu, /[;:]\s/gu, /,\s/gu, /\s/gu];

/** Placeholder written by the Foundry sanitizer; a chunk never splits it. */
const PLACEHOLDER = /__FVTT_\d+__/gu;

/**
 * Find the end of the last boundary inside a window of the text.
 * @param window Beginning of the text, as long as the chunk limit.
 */
function lastBoundary(window: string) {
  for (const pattern of BOUNDARIES) {
    let end = -1;
    for (const match of window.matchAll(pattern)) end = (match.index ?? 0) + match[0].length;
    if (end > 0) return end;
  }
  return -1;
}

/**
 * Move a hard cut before the placeholder it would otherwise split.
 * @param text Text being cut.
 * @param maxLength Requested cut position.
 */
function safeCut(text: string, maxLength: number) {
  for (const match of text.matchAll(PLACEHOLDER)) {
    const start = match.index ?? 0;
    if (start < maxLength && maxLength < start + match[0].length) return start;
  }
  return maxLength;
}

/**
 * Split a text into chunks a provider accepts, preferring sentence and word
 * boundaries. Joining the chunks returns the original text.
 * @param text Text to split.
 * @param maxLength Longest chunk, in characters.
 */
export function splitIntoChunks(text: string, maxLength: number): string[] {
  if (!Number.isInteger(maxLength) || maxLength <= 0) {
    throw new RangeError("The chunk length must be a positive integer.");
  }

  const chunks: string[] = [];
  let rest = text;
  while (rest.length > maxLength) {
    let cut = lastBoundary(rest.slice(0, maxLength));
    if (cut <= 0) cut = safeCut(rest, maxLength);
    if (cut <= 0) cut = maxLength;
    chunks.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  if (rest.length > 0) chunks.push(rest);
  return chunks;
}
