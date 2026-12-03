// The admin dashboard. Server-rendered: hovering a bar shows its value without any script.
import type { DayCount, Metrics } from "@skillpath/core";
import Link from "next/link";
import type { ReactNode } from "react";

export const RANGES = [7, 30, 90] as const;

const number = (n: number) => n.toLocaleString("en-US");
const share = (part: number, whole: number) =>
  whole > 0 ? `${Math.round((part / whole) * 100)}%` : "No data";
const shortDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <div>
        <h2 className="subtitle">{title}</h2>
        {note && <p className="muted">{note}</p>}
      </div>
      {children}
    </section>
  );
}

function Tiles({ items }: { items: [label: string, value: string, note?: string][] }) {
  return (
    <dl className="tiles">
      {items.map(([label, value, note]) => (
        <div key={label} className="tile">
          <dt>{label}</dt>
          <dd className="tile-value">{value}</dd>
          {note && <dd className="muted">{note}</dd>}
        </div>
      ))}
    </dl>
  );
}

/** One column per day. The same numbers are in a table underneath. */
function Columns({ title, data }: { title: string; data: DayCount[] }) {
  const top = Math.max(1, ...data.map((d) => d.n));
  return (
    <figure className="card m-0 flex min-w-0 flex-col gap-2">
      <figcaption className="font-semibold">{title}</figcaption>
      <p className="muted">Highest day: {number(Math.max(0, ...data.map((d) => d.n)))}</p>
      <div className="columns" aria-hidden="true">
        {data.map((d, i) => (
          <span key={d.date} className="column">
            <i style={{ height: d.n ? `${Math.max(3, (d.n / top) * 100)}%` : 0 }} />
            <b className={i < data.length / 2 ? "left-0" : "right-0"}>
              {shortDate(d.date)}: {number(d.n)}
            </b>
          </span>
        ))}
      </div>
      <p className="muted flex justify-between">
        <span>{shortDate(data[0]!.date)}</span>
        <span>{shortDate(data.at(-1)!.date)}</span>
      </p>
      <details>
        <summary className="link-button flex cursor-pointer items-center">Show as a table</summary>
        <table className="data">
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">{title}</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.date}>
                <th scope="row">{shortDate(d.date)}</th>
                <td>{number(d.n)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** Labelled horizontal bars, each measured against the largest. */
function Bars({ rows, of }: { rows: { label: string; n: number }[]; of?: number }) {
  const top = of ?? Math.max(1, ...rows.map((r) => r.n));
  return (
    <ul className="card m-0 flex list-none flex-col gap-3">
      {rows.map((row) => (
        <li key={row.label} className="flex flex-col gap-1">
          <p className="flex justify-between gap-3 text-sm">
            <span>{row.label}</span>
            <span className="font-semibold whitespace-nowrap">
              {number(row.n)}
              {of !== undefined && of > 0 && ` · ${share(row.n, of)}`}
            </span>
          </p>
          <div className="meter" aria-hidden="true">
            <i style={{ width: `${top > 0 ? Math.min(100, (row.n / top) * 100) : 0}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

const USAGE = { generation: "Lessons written", research: "Research runs", coach: "Coach replies" };

export function Dashboard({ metrics: m }: { metrics: Metrics }) {
  const range = `Last ${m.days} days`;
  const atLimit = m.usage.filter((u) => u.used >= u.cap);
  const attention: [text: string, href: string][] = [];
  if (atLimit.length) {
    attention.push([
      `Today's limit is reached for: ${atLimit.map((u) => USAGE[u.kind].toLowerCase()).join(", ")}.`,
      "#usage",
    ]);
  }
  if (m.lessons.reports) {
    attention.push([`Mistakes reported by learners: ${m.lessons.reports}.`, "/admin/lessons"]);
  }
  if (m.research.failed) {
    attention.push([`Research runs that failed: ${m.research.failed}.`, "/admin/sources"]);
  }
  if (m.jobs.failing) {
    attention.push([`Companies failing to collect: ${m.jobs.failing}.`, "/admin/sources"]);
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="title">Dashboard</h1>
        <nav aria-label="Range" className="flex gap-1">
          {RANGES.map((days) => (
            <Link
              key={days}
              href={`/admin?days=${days}`}
              aria-current={days === m.days ? "page" : undefined}
              className="bar-link"
            >
              {days} days
            </Link>
          ))}
        </nav>
      </div>

      {attention.length > 0 && (
        <ul className="note note--error m-0 list-none">
          {attention.map(([text, href]) => (
            <li key={text}>
              <a href={href}>{text}</a>
            </li>
          ))}
        </ul>
      )}

      <Section title="People" note={`${range}. Active means finished a lesson or review.`}>
        <Tiles
          items={[
            ["Accounts", number(m.users.total), "All time"],
            ["New accounts", number(m.users.new)],
            ["Active learners", number(m.users.active)],
            [
              "Came back this week",
              share(m.users.returning.active, m.users.returning.of),
              `${number(m.users.returning.active)} of ${number(m.users.returning.of)} older than a week`,
            ],
          ]}
        />
        <div className="grid gap-4 md:grid-cols-2">
          <Columns title="Active learners a day" data={m.activeByDay} />
          <Columns title="New accounts a day" data={m.signupsByDay} />
        </div>
      </Section>

      <div className="grid gap-8 md:grid-cols-2">
        <Section title="Where people get to" note="All accounts, all time unless stated.">
          <Bars rows={m.funnel.map((f) => ({ label: f.step, n: f.n }))} of={m.users.total} />
          <p className="muted">Uploaded a resume that was read: {number(m.resumesRead)}.</p>
        </Section>
        <Section title="Most chosen roles" note="Learners with each target role.">
          {m.topRoles.length ? (
            <Bars rows={m.topRoles.map((r) => ({ label: r.name, n: r.n }))} />
          ) : (
            <p className="muted">No target roles yet.</p>
          )}
        </Section>
      </div>

      <Section title="Learning" note={`${range}, except quiz answers.`}>
        <Tiles
          items={[
            ["Topics learned", number(m.learning.topics)],
            ["Reviews done", number(m.learning.reviews)],
            ["Tasks tried at work", number(m.learning.tried)],
            [
              "Quiz answers right",
              share(m.learning.quiz.correct, m.learning.quiz.answered),
              `All time, ${number(m.learning.quiz.answered)} answers`,
            ],
          ]}
        />
      </Section>

      <Section title="Lesson quality" note={`${range}, except totals.`}>
        <Tiles
          items={[
            ["Lessons written", number(m.lessons.written)],
            ["Rewritten after the check", share(m.lessons.rewritten, m.lessons.written)],
            ["Live lessons", number(m.lessons.live), "Now"],
            ["Failed the check", number(m.lessons.failed), "All time"],
            [
              "Rated helpful",
              share(m.lessons.helpful, m.lessons.rated),
              `${number(m.lessons.rated)} ratings`,
            ],
            ["Mistakes reported", number(m.lessons.reports)],
          ]}
        />
      </Section>

      <div id="usage" className="grid gap-8 md:grid-cols-2">
        <Section title="AI use today" note="Against the daily limits, from midnight UTC.">
          <ul className="card m-0 flex list-none flex-col gap-3">
            {m.usage.map((u) => (
              <li key={u.kind} className="flex flex-col gap-1">
                <p className="flex justify-between text-sm">
                  <span>{USAGE[u.kind]}</span>
                  <span className="font-semibold">
                    {number(u.used)} of {number(u.cap)}
                    {u.used >= u.cap && " · limit reached"}
                  </span>
                </p>
                <div className="meter" aria-hidden="true">
                  <i
                    style={{ width: `${u.cap > 0 ? Math.min(100, (u.used / u.cap) * 100) : 100}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </Section>
        <Section title="Reminders" note="People who allowed notifications.">
          <Tiles
            items={[
              ["On the web", number(m.reminders.web)],
              ["On Android", number(m.reminders.android)],
            ]}
          />
        </Section>
      </div>

      <Section title="Job data and research" note={`Research: ${range.toLowerCase()}.`}>
        <Tiles
          items={[
            [
              "Job posts",
              number(m.jobs.postings),
              m.jobs.lastFetchedAt
                ? `Last collected ${shortDate(m.jobs.lastFetchedAt.toISOString().slice(0, 10))}`
                : "Not collected yet",
            ],
            ["Companies collected", number(m.jobs.companies), `${number(m.jobs.failing)} failing`],
            ["Research finished", number(m.research.done), `${number(m.research.failed)} failed`],
            [
              "Without enough job posts",
              share(m.research.thin, m.research.done),
              "List drafted by AI",
            ],
          ]}
        />
      </Section>
    </>
  );
}
