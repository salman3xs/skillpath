/** Checks a drafted list of subtopics in code, so a bad draft cannot break the daily order. */
import { type Level, levelRank } from "./level";
import { cleanTerm, slugify } from "./text";

export const MIN_SUBTOPICS = 5;
export const MAX_SUBTOPICS = 25;

export interface SubtopicDraft {
  name: string;
  description: string;
  level: Level;
  /** Names of other drafted subtopics to learn first. */
  prerequisites: string[];
  /** Numbers of the postings that ask for it. */
  postings: number[];
}

export interface Subtopic {
  slug: string;
  name: string;
  description: string;
  level: Level;
  prerequisites: string[]; // slugs
  jdIds: string[];
  evidence: "jd" | "model";
  demandShare: number;
  orderIndex: number;
}

/** Whether `from` depends on `target`, directly or through others. */
function dependsOn(graph: Map<string, Set<string>>, from: string, target: string): boolean {
  const pending = [from];
  const seen = new Set<string>();
  while (pending.length) {
    const next = pending.pop()!;
    if (next === target) return true;
    if (seen.has(next)) continue;
    seen.add(next);
    pending.push(...(graph.get(next) ?? []));
  }
  return false;
}

export function buildGraph(drafts: SubtopicDraft[], jdIds: string[]): Subtopic[] {
  const unique = new Map<string, SubtopicDraft>();
  for (const draft of drafts) {
    const slug = slugify(draft.name);
    if (!slug) continue;
    const earlier = unique.get(slug);
    if (earlier) earlier.postings = [...earlier.postings, ...draft.postings];
    else unique.set(slug, { ...draft });
  }
  const kept = [...unique].slice(0, MAX_SUBTOPICS);
  const slugs = new Set(kept.map(([slug]) => slug));

  // Add prerequisites one at a time, skipping unknown ones and any that would close a loop.
  const graph = new Map<string, Set<string>>(kept.map(([slug]) => [slug, new Set<string>()]));
  for (const [slug, draft] of kept) {
    for (const name of draft.prerequisites) {
      const before = slugify(name);
      if (slugs.has(before) && before !== slug && !dependsOn(graph, before, slug)) {
        graph.get(slug)!.add(before);
      }
    }
  }

  const subtopics = kept.map(([slug, draft]) => {
    const cited = [...new Set(draft.postings)].flatMap((n) => (jdIds[n] ? [jdIds[n]] : []));
    return {
      slug,
      name: cleanTerm(draft.name),
      description: draft.description.trim(),
      level: draft.level,
      prerequisites: [...graph.get(slug)!],
      jdIds: cited,
      evidence: cited.length ? ("jd" as const) : ("model" as const),
      demandShare: jdIds.length ? cited.length / jdIds.length : 0,
    };
  });

  // Learning order: prerequisites first, then easier, then more in demand.
  const draftedAt = new Map(kept.map(([slug], at) => [slug, at]));
  const ordered: Subtopic[] = [];
  const placed = new Set<string>();
  while (ordered.length < subtopics.length) {
    const next = subtopics
      .filter((s) => !placed.has(s.slug) && s.prerequisites.every((p) => placed.has(p)))
      .sort(
        (a, b) =>
          levelRank(a.level) - levelRank(b.level) ||
          b.demandShare - a.demandShare ||
          draftedAt.get(a.slug)! - draftedAt.get(b.slug)!,
      )[0]!;
    placed.add(next.slug);
    ordered.push({ ...next, orderIndex: ordered.length });
  }
  return ordered;
}
