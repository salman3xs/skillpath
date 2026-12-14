import { type Level, levelRank, LEVELS } from "./level";
import { groupBy } from "./text";

export const TOP_SKILLS = 15;

export interface Mention {
  jdId: string;
  skillId: string;
  required: boolean;
  level: Level | null;
}

export interface RankedSkill {
  skillId: string;
  /** (required mentions + half the optional ones) / relevant postings. */
  weight: number;
  requiredLevel: Level;
  jdCount: number;
}

export function rankSkills(mentions: Mention[], relevant: number, top = TOP_SKILLS): RankedSkill[] {
  if (relevant <= 0) return [];
  const ranked = [...groupBy(mentions, (m) => m.skillId)].map(([skillId, all]) => {
    const perJd = new Map<string, Mention>();
    for (const mention of all) {
      if (!perJd.get(mention.jdId)?.required) perJd.set(mention.jdId, mention);
    }
    const unique = [...perJd.values()];
    const required = unique.filter((m) => m.required).length;
    // The level most postings ask for; a tie goes to the one nearer the middle.
    const votes = LEVELS.map((level) => ({
      level,
      n: unique.filter((m) => m.level === level).length,
    })).sort(
      (a, b) => b.n - a.n || Math.abs(levelRank(a.level) - 1) - Math.abs(levelRank(b.level) - 1),
    );
    return {
      skillId,
      weight: Math.min(1, (required + 0.5 * (unique.length - required)) / relevant),
      requiredLevel: votes[0]!.n > 0 ? votes[0]!.level : ("intermediate" as Level),
      jdCount: unique.length,
    };
  });
  return ranked
    .sort(
      (a, b) => b.weight - a.weight || b.jdCount - a.jdCount || a.skillId.localeCompare(b.skillId),
    )
    .slice(0, top);
}
