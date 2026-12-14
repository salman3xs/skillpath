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

/** Removes email addresses, links and phone numbers. */
export function redactContacts(text: string): string {
  return text
    .replace(/[\p{L}\p{N}._%+-]+\s?@\s?[\p{L}\p{N}.-]+\.\p{L}{2,}/gu, "[email]")
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, "[link]")
    .replace(/\b(?:linkedin|github|facebook|instagram|twitter)\.com\/\S*/gi, "[link]")
    .replace(/\+?\(?\d[\d ().-]{8,}\d/g, (found) => {
      // Ranges of years ("2019 - 2023") are not phone numbers.
      const digits = found.replace(/\D/g, "");
      const years = /^(?:\s*(?:19|20)\d\d\s*[-–.]?\s*){2}$/.test(found);
      return digits.length >= 10 && digits.length <= 15 && !years ? "[phone]" : found;
    });
}

export function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let from = 0; from < items.length; from += size) chunks.push(items.slice(from, from + size));
  return chunks;
}

/** Items gathered by key, in first-seen order. Map.groupBy is missing before Node 21. */
export function groupBy<K, T>(items: readonly T[], key: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const at = key(item);
    const group = groups.get(at);
    if (group) group.push(item);
    else groups.set(at, [item]);
  }
  return groups;
}

/** The words of a name that carry meaning. */
export const keyWords = (name: string) =>
  slugify(name)
    .split("-")
    .filter((w) => w.length > 2 && !["and", "the", "for", "with"].includes(w));

/** The share of words two names have in common, from 0 to 1. */
export function wordOverlap(a: string, b: string): number {
  const left = new Set(keyWords(a));
  const right = new Set(keyWords(b));
  const shared = [...left].filter((w) => right.has(w)).length;
  return shared ? shared / new Set([...left, ...right]).size : 0;
}
