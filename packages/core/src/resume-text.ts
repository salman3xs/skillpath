/** Getting text out of a resume, and personal details out of the text. */
import { redactContacts } from "@skillpath/research";
import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";
import type { ResumeType } from "./resume";

export async function extractText(bytes: Uint8Array, type: ResumeType): Promise<string> {
  if (type === "docx") {
    return (await mammoth.extractRawText({ buffer: Buffer.from(bytes) })).value;
  }
  const parser = new PDFParse({ data: new Uint8Array(bytes) });
  try {
    // Page markers would otherwise count as text in a scanned file.
    return (await parser.getText({ pageJoiner: "" })).text;
  } finally {
    await parser.destroy();
  }
}

const PERSONAL_LABEL =
  /^\W*(?:(?:full |candidate )?name|father'?s?(?: name)?|mother'?s?(?: name)?|husband'?s?(?: name)?|spouse|address|permanent address|current address|date of birth|d\.?o\.?b\.?|age|gender|sex|marital status|nationality|religion|passport(?: no\.?| number)?|aadhaar(?: no\.?| number)?|pan(?: no\.?| number)?|mobile|phone|contact(?: no\.?| number)?|e-?mail)\s*[:\-–]/i;
const ADDRESS_WORDS =
  /\b(road|rd|street|st|lane|nagar|colony|sector|flat|house|plot|apartment|apartments|society|chowk|marg|village|district|dist|taluka|tehsil|near|opposite|opp|floor|building|block|phase)\b/i;
const PIN_CODE = /\b[1-9]\d{2}\s?\d{3}\b/;
const ENDS_IN_PIN = /\b[1-9]\d{2}\s?\d{3}(?:\s*,?\s*india)?\.?$/i;
const HEADING =
  /\b(resume|curriculum|vitae|cv|profile|summary|objective|experience|education|skills|biodata|bio-data|manager|executive|engineer|accountant|developer|teacher|nurse|officer|assistant|specialist|analyst|consultant)\b/i;

function looksLikeName(line: string): boolean {
  const words = line.trim().split(/\s+/);
  return (
    words.length >= 1 &&
    words.length <= 5 &&
    line.length <= 60 &&
    !HEADING.test(line) &&
    words.every((word) => /^[\p{Lu}][\p{L}.'-]*$/u.test(word))
  );
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Removes the name, email, phone and address, and other personal details common on resumes.
 * It works from patterns, so it lowers what is sent to the model but cannot promise that
 * nothing personal remains.
 */
export function redactResume(text: string, knownName?: string | null): string {
  const lines = text.split(/\r?\n/).map((line) => line.trim());
  const emailNames = (text.match(/[\p{L}\p{N}._%+-]+(?=@)/gu) ?? []).flatMap((local) =>
    local.split(/[^\p{L}]+/u).filter((part) => part.length >= 4),
  );
  const top = lines.filter(Boolean).slice(0, 4);
  const labelled = lines.flatMap(
    (line) => line.match(/^\W*(?:full |candidate )?name\s*[:\-–]\s*(.+)$/i)?.[1] ?? [],
  );
  // The name is usually one of the first lines, possibly after a "Resume" heading.
  const first = top.find(looksLikeName);
  const names = [knownName, first, ...labelled].filter((n): n is string => Boolean(n?.trim()));
  const nameParts = new Set(
    [
      ...names,
      ...names.flatMap((n) => n.split(/\s+/).filter((part) => part.replace(/\./g, "").length >= 3)),
      ...emailNames.filter((part) => top.join(" ").toLowerCase().includes(part.toLowerCase())),
    ].map((n) => n.trim()),
  );

  // The contact block is at the top, so anything with a postal code there is an address.
  const contactBlock = new Set(lines.filter(Boolean).slice(0, 6));
  let result = lines
    .filter(
      (line) =>
        !PERSONAL_LABEL.test(line) &&
        !(
          PIN_CODE.test(line) &&
          (ADDRESS_WORDS.test(line) ||
            contactBlock.has(line) ||
            (line.includes(",") && ENDS_IN_PIN.test(line)))
        ),
    )
    // A line with several comma-separated address words is an address without a PIN code.
    .filter((line) => !(line.split(",").length >= 3 && ADDRESS_WORDS.test(line) && /\d/.test(line)))
    .join("\n");
  result = redactContacts(result);
  // Longest first, so a full name goes before its parts.
  for (const part of [...nameParts].sort((a, b) => b.length - a.length)) {
    result = result.replace(
      new RegExp(`(?<![\\p{L}])${escape(part)}(?![\\p{L}])`, "giu"),
      "[name]",
    );
  }
  return result.replace(/\n{3,}/g, "\n\n").trim();
}
