/** Facts about the public site, used by metadata, the sitemap and structured data. */
export const siteName = "SkillPath";
export const siteTagline = "Learn the skills your next job asks for, five minutes a day.";
export const siteDescription =
  "Upload your resume, pick the role you want, and get a short daily lesson on the skills that current job posts ask for. Made for people in every kind of job, not only tech.";

/** For generated images, which cannot read the stylesheet's tokens. */
export const imageColors = { ink: "#14171d", pear: "#f5d020", card: "#fcfbf6" };

export function siteUrl(): URL {
  try {
    return new URL(process.env.APP_URL || "http://localhost:3000");
  } catch {
    return new URL("http://localhost:3000");
  }
}

export const absolute = (path: string) => new URL(path, siteUrl()).toString();

/** "a" or "an", for headings such as "become an Accountant". */
export const withArticle = (word: string) => {
  // Acronyms follow how their first letter is spoken: "an HR Manager", "a CFO".
  const an = /^[A-Z]{2,}(?![a-z])/.test(word) ? /^[AEFHILMNORSX]/.test(word) : /^[aeiou]/i.test(word);
  return `${an ? "an" : "a"} ${word}`;
};
