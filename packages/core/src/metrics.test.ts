import { researchRuns, roles, users, userTargets } from "@skillpath/db";
import { createTestDb } from "@skillpath/db/testing";
import { afterAll, beforeAll, expect, test } from "vitest";
import { getMetrics } from "./metrics";

let database: Awaited<ReturnType<typeof createTestDb>>;
const now = new Date("2026-03-20T12:00:00Z");

beforeAll(async () => {
  database = await createTestDb();
});
afterAll(() => database.close());

test("an empty installation counts zero everywhere", async () => {
  const metrics = await getMetrics(database.db, 7, now, {});
  expect(metrics.users).toEqual({ total: 0, new: 0, active: 0, returning: { active: 0, of: 0 } });
  expect(metrics.activeByDay).toHaveLength(7);
  expect(metrics.activeByDay.at(-1)).toEqual({ date: "2026-03-20", n: 0 });
  expect(metrics.jobs.lastFetchedAt).toBeNull();
});

test("counts the range, the funnel and today's use", async () => {
  const { db } = database;
  const joined = await db
    .insert(users)
    .values([
      { email: "old@example.com", createdAt: new Date("2026-01-01T00:00:00Z") },
      { email: "new@example.com", createdAt: new Date("2026-03-19T23:00:00Z") },
    ])
    .returning({ id: users.id });
  const [role] = await db.insert(roles).values({ slug: "clerk", name: "Clerk" }).returning();
  await db.insert(userTargets).values({ userId: joined[0]!.id, roleId: role!.id });
  await db
    .insert(researchRuns)
    .values({ roleId: role!.id, query: "Clerk", country: "IN", status: "done", createdAt: now });

  const metrics = await getMetrics(db, 7, now, { DAILY_RESEARCH_CAP: "4" });
  expect(metrics.users).toMatchObject({ total: 2, new: 1, returning: { active: 0, of: 1 } });
  expect(metrics.funnel.map((f) => f.n)).toEqual([2, 1, 0, 0, 0]);
  expect(metrics.signupsByDay.at(-2)).toEqual({ date: "2026-03-19", n: 1 });
  expect(metrics.research).toEqual({ done: 1, failed: 0, thin: 1 });
  expect(metrics.usage.find((u) => u.kind === "research")).toMatchObject({ used: 1, cap: 4 });
  expect(metrics.topRoles).toEqual([{ name: "Clerk", n: 1 }]);
});
