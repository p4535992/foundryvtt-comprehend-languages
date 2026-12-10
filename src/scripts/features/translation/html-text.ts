/**
 * Read the text of an HTML fragment and split it into paragraphs.
 * @module
 */

/**
 * Split an HTML string into its tags and the text between them.
 * @param inputHtml HTML fragment to split.
 */
export function splitHtml(inputHtml: string): string[] {
  const tagPositions: number[] = [];
  [...inputHtml].forEach((character, index) => {
    if (character === "<" || character === ">") tagPositions.push(index);
  });

  const openings: number[] = [];
  const closings: number[] = [];
  tagPositions.forEach((position, index) => {
    if (index % 2 === 0) openings.push(position);
    else closings.push(position);
  });

  const output: string[] = [];
  openings.forEach((start, index) => {
    const end = closings[index];
    const nextStart = openings[index + 1];
    output.push(inputHtml.slice(start, end + 1));
    const hasGap = !Number.isNaN(nextStart) && nextStart - end >= 2;
    if (hasGap) output.push(inputHtml.slice(end + 1, nextStart));
  });
  return output;
}

/**
 * Split an HTML string after every closing paragraph, keeping the delimiter.
 * @param inputHtml HTML fragment to split.
 */
export function splitAtParagraphs(inputHtml: string): string[] {
  return inputHtml
    .split("</p>")
    .filter((element) => element.length > 0)
    .map((element) => (element.startsWith("<p") ? `${element}</p>` : element));
}

/**
 * Report whether an HTML fragment carries text besides its tags.
 * @param inputHtml HTML fragment to inspect.
 */
export function hasTranslatableText(inputHtml: string) {
  return inputHtml.replace(/<[^>]*>/g, "").trim().length > 0;
}

/**
 * Reduce an HTML fragment to the plain text a translator receives when the
 * formatting is not preserved.
 * @param inputHtml HTML fragment to reduce.
 */
export function htmlToPlainText(inputHtml: string) {
  return inputHtml
    .replace(/<br\s*\/?>/giu, "\n")
    .replace(/<\/(?:p|div|li|h[1-6]|tr|section)>/giu, "\n")
    .replace(/<[^>]*>/gu, "")
    .replace(/&nbsp;/giu, " ")
    .replace(/&lt;/giu, "<")
    .replace(/&gt;/giu, ">")
    .replace(/&quot;/giu, '"')
    .replace(/&#39;/giu, "'")
    .replace(/&amp;/giu, "&")
    .replace(/[ \t]+/gu, " ")
    .replace(/\n{3,}/gu, "\n\n")
    .trim();
}

/**
 * Escape the characters that would otherwise become markup.
 * @param text Plain text to escape.
 */
export function escapeHtml(text: string) {
  return text
    .replace(/&/gu, "&amp;")
    .replace(/</gu, "&lt;")
    .replace(/>/gu, "&gt;")
    .replace(/"/gu, "&quot;")
    .replace(/'/gu, "&#39;");
}
