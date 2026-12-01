/** What a person typed, tidied but otherwise unchanged. */
export function cleanTerm(term: string): string {
  return term
    .normalize("NFKC")
    .replace(/\p{Cc}/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

/** The form used to compare names. Keeps "C", "C++" and "C#" apart. */
export function slugify(term: string): string {
  return cleanTerm(term)
    .toLowerCase()
    .replace(/\+/g, " plus ")
    .replace(/#/g, " sharp ")
    .replace(/&/g, " and ")
    .replace(/(^|\s)\.(?=\p{L})/gu, "$1dot ")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
}

export function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let from = 0; from < items.length; from += size) chunks.push(items.slice(from, from + size));
  return chunks;
}
