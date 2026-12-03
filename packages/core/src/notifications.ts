/** The daily reminder: settings, device tokens, and sending. */
import {
  type Database,
  learningSessions,
  pathItems,
  pushSubscriptions,
  skills,
  subtopics,
  users,
} from "@skillpath/db";
import type { Notifier } from "@skillpath/plugins";
import { and, asc, eq, inArray, lte, sql } from "drizzle-orm";
import { UserError } from "./errors";
import { localDate, rebuildQueue } from "./queue-state";

const MAX_FAILURES = 5;
const MAX_TOKENS = 10;

export interface NotificationSettings {
  /** HH:MM in the user's time zone. */
  notifyTime: string;
  timezone: string;
  paused: boolean;
  devices: number;
  weeklyGoal: number;
}

const validZone = (zone: string) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
};

export async function getSettings(db: Database, userId: string): Promise<NotificationSettings> {
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user) throw new UserError("not_found", "Account not found.");
  const tokens = await db
    .select({ id: pushSubscriptions.id })
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.userId, userId));
  return {
    notifyTime: (user.notifyTimes[0] ?? "09:00").slice(0, 5),
    timezone: user.timezone,
    paused: user.notifyPausedAt !== null,
    devices: tokens.length,
    weeklyGoal: user.weeklyGoal,
  };
}

export async function updateSettings(
  db: Database,
  userId: string,
  change: { notifyTime?: string; timezone?: string; paused?: boolean; weeklyGoal?: number },
  now = new Date(),
) {
  const set: Partial<typeof users.$inferInsert> = {};
  if (change.notifyTime !== undefined) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(change.notifyTime)) {
      throw new UserError("invalid_request", "Choose a time such as 08:30.");
    }
    set.notifyTimes = [change.notifyTime];
  }
  if (change.timezone !== undefined) {
    if (!validZone(change.timezone)) {
      throw new UserError("invalid_request", "That time zone is not recognised.");
    }
    set.timezone = change.timezone;
  }
  if (change.weeklyGoal !== undefined) {
    if (!Number.isInteger(change.weeklyGoal) || change.weeklyGoal < 1 || change.weeklyGoal > 7) {
      throw new UserError("invalid_request", "Choose a weekly goal from 1 to 7 days.");
    }
    set.weeklyGoal = change.weeklyGoal;
  }
  if (change.paused !== undefined) set.notifyPausedAt = change.paused ? now : null;
  if (Object.keys(set).length) await db.update(users).set(set).where(eq(users.id, userId));
}

/** Remembers a browser or phone, moving it to this user if someone else had it. */
export async function registerToken(
  db: Database,
  userId: string,
  token: string,
  platform: "web" | "android",
) {
  const own = await db
    .select({ token: pushSubscriptions.token })
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.userId, userId))
    .orderBy(asc(pushSubscriptions.createdAt));
  if (own.length >= MAX_TOKENS && !own.some((t) => t.token === token)) {
    await db.delete(pushSubscriptions).where(eq(pushSubscriptions.token, own[0]!.token));
  }
  await db
    .insert(pushSubscriptions)
    .values({ userId, token, platform })
    .onConflictDoUpdate({
      target: pushSubscriptions.token,
      set: { userId, platform, failureCount: 0 },
    });
}

export async function removeToken(db: Database, userId: string, token: string) {
  await db
    .delete(pushSubscriptions)
    .where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.token, token)));
}

const clock = (time: Date, timezone: string) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(time);

/**
 * Sends today's reminder to every user whose time has come, who has a lesson waiting and has
 * not been reminded today. Run every few minutes. Returns how many users were reminded.
 */
export async function sendDueReminders(deps: {
  db: Database;
  notifier: Notifier;
  appUrl?: string;
  now?: () => Date;
}): Promise<number> {
  const { db, notifier } = deps;
  const now = deps.now?.() ?? new Date();
  const appUrl = (deps.appUrl ?? process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

  const withDevices = await db
    .selectDistinct({ userId: pushSubscriptions.userId })
    .from(pushSubscriptions);
  if (withDevices.length === 0) return 0;
  const people = await db
    .select()
    .from(users)
    .where(
      inArray(
        users.id,
        withDevices.map((d) => d.userId),
      ),
    );

  let reminded = 0;
  for (const user of people) {
    try {
      if (user.notifyPausedAt) continue;
      const wanted = (user.notifyTimes[0] ?? "09:00").slice(0, 5);
      if (clock(now, user.timezone) < wanted) continue;

      const today = localDate(now, user.timezone);
      await rebuildQueue(deps, user.id);
      const [first] = await db
        .select({ kind: pathItems.kind, topic: subtopics.name, skill: skills.name })
        .from(pathItems)
        .innerJoin(subtopics, eq(subtopics.id, pathItems.subtopicId))
        .innerJoin(skills, eq(skills.id, subtopics.skillId))
        .where(
          and(
            eq(pathItems.userId, user.id),
            eq(pathItems.status, "planned"),
            lte(pathItems.plannedDate, today),
          ),
        )
        .orderBy(asc(pathItems.plannedDate), asc(pathItems.kind), asc(pathItems.id))
        .limit(1);
      if (!first) continue;

      // One reminder a day: whoever inserts this row sends it.
      const [claim] = await db
        .insert(learningSessions)
        .values({ userId: user.id, date: today, slot: 1, notifiedAt: now })
        .onConflictDoNothing()
        .returning({ id: learningSessions.id });
      if (!claim) continue;

      const message = {
        title: first.kind === "review" ? "Time for a quick review" : "Your 5-minute lesson is ready",
        body: first.kind === "review" ? `Review: ${first.topic}` : `${first.skill}: ${first.topic}`,
        url: `${appUrl}/app`,
      };
      const devices = await db
        .select()
        .from(pushSubscriptions)
        .where(eq(pushSubscriptions.userId, user.id));
      let delivered = 0;
      for (const device of devices) {
        try {
          const result = await notifier.send(device.token, message);
          if (result === "sent") {
            delivered++;
            if (device.failureCount) {
              await db
                .update(pushSubscriptions)
                .set({ failureCount: 0 })
                .where(eq(pushSubscriptions.id, device.id));
            }
          } else {
            await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, device.id));
          }
        } catch (error) {
          console.error(`Notification failed: ${(error as Error).message}`);
          await db
            .update(pushSubscriptions)
            .set({ failureCount: sql`${pushSubscriptions.failureCount} + 1` })
            .where(eq(pushSubscriptions.id, device.id));
          await db
            .delete(pushSubscriptions)
            .where(
              and(
                eq(pushSubscriptions.id, device.id),
                sql`${pushSubscriptions.failureCount} >= ${MAX_FAILURES}`,
              ),
            );
        }
      }
      // Nothing got through: let the next run try again.
      if (delivered === 0) {
        await db.delete(learningSessions).where(eq(learningSessions.id, claim.id));
      } else {
        reminded++;
      }
    } catch (error) {
      console.error(`Reminder for a user failed: ${(error as Error).message}`);
    }
  }
  return reminded;
}
