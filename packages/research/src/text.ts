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
