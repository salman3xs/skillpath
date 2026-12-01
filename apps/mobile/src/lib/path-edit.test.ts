import type { TargetView } from "@skillpath/api-contract";
import { describe, expect, it } from "vitest";
import { applyEdit } from "./path-edit";

const skills = (["a:learning", "b:removed", "c:queued", "d:known"] as const).map((entry) => {
  const [skillId, status] = entry.split(":") as [string, TargetView["skills"][number]["status"]];
  return { skillId, status } as TargetView["skills"][number];
});
const show = (list: ReturnType<typeof applyEdit>) =>
  list.map((s) => `${s.skillId}:${s.status}`);

describe("path edits", () => {
  it("moves past removed skills and keeps them last", () => {
    expect(show(applyEdit(skills, { type: "move", skillId: "c", by: -1 }))).toEqual([
      "c:queued",
      "a:queued",
      "d:known",
      "b:removed",
    ]);
  });

  it("restores a removed skill when it is added again", () => {
    expect(show(applyEdit(skills, { type: "add", skillId: "b" }))[1]).toBe("b:queued");
    expect(show(applyEdit(skills, { type: "add", skillId: "e" }))).toContain("e:queued");
  });
});
