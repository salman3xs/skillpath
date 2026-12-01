/** The app's side of editing a path: the whole list is sent back after each change. */
import type { TargetView } from "@skillpath/api-contract";

export type Edit =
  | { type: "move"; skillId: string; by: -1 | 1 }
  | { type: "status"; skillId: string; status: "queued" | "known" | "removed" }
  | { type: "add"; skillId: string };

export function applyEdit(skills: TargetView["skills"], edit: Edit) {
  const list = skills.map((s) => ({
    skillId: s.skillId,
    status:
      s.status === "learning" || s.status === "done" ? ("queued" as const) : s.status,
  }));
  const at = list.findIndex((s) => s.skillId === edit.skillId);
  if (edit.type === "add") {
    if (at < 0) list.push({ skillId: edit.skillId, status: "queued" });
    else if (list[at]!.status === "removed") list[at]!.status = "queued";
  } else if (at >= 0 && edit.type === "status") {
    list[at]!.status = edit.status;
  } else if (at >= 0 && edit.type === "move") {
    let other = at + edit.by;
    while (list[other]?.status === "removed") other += edit.by;
    if (list[other]) [list[at], list[other]] = [list[other]!, list[at]!];
  }
  // Removed skills go last.
  return list.sort((a, b) => Number(a.status === "removed") - Number(b.status === "removed"));
}
