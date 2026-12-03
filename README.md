# SkillPath

Five minutes a day towards the role you want. "SkillPath" is a working name.

**Status:** milestones M0 to M6. You can upload a resume, choose a target role, get a skill path drawn from current job posts, edit and confirm it, and learn one new topic a day through a short lesson and quiz, with reviews after 1, 7, 21 and 60 days and a daily reminder. Reminders use Firebase Cloud Messaging and need your own Firebase project (see `.env.example`); without one they are printed in the worker's terminal.

## What you need

- Node 24 and pnpm 12
- A [Gemini API key](https://aistudio.google.com/apikey)

## Run it

First time only:

```sh
cp .env.example .env     # then fill in AUTH_SECRET, LLM_API_KEY and EMBEDDING_API_KEY
pnpm install
```

Then use two terminals:

```sh
pnpm db:local            # terminal 1: local database
pnpm dev                 # terminal 2: web app and worker, once the database says it is ready
```

Open http://localhost:3000. Enter your email, then copy the sign-in link printed in the `pnpm dev` terminal.

On a new installation the worker collects job posts at once (a few minutes), then every night. To collect by hand, run `pnpm collect`.

**Privacy:** resume text, job posts and typed skills are sent to Google's Gemini. On the free tier Google may use them to improve its products, so use only test data until billing is enabled. Names and contact details are removed from resumes by pattern matching, which cannot catch everything.

### The database

`pnpm db:local` runs an embedded Postgres ([PGlite](https://pglite.dev)), so there is nothing to install. It applies migrations when it starts and keeps data in `.data/`; delete that folder to start again. It runs one query at a time and is meant for development only.

To use another Postgres with the `vector` extension, such as [Neon](https://neon.tech), set `DATABASE_URL` in `.env`, run `pnpm db:migrate` and skip `pnpm db:local`.

### Admin screen

Sign in once, run `pnpm admin:grant you@example.com`, then open http://localhost:3000/admin to see the dashboard (accounts, activity, lesson quality, AI use against the daily limits, job data), review reported lessons, merge or hide skills and roles and manage the companies collected from.

## Run the Android app

Keep `pnpm dev` running, then in another terminal:

```sh
pnpm mobile
```

**On a phone:** install Expo Go, join the same Wi-Fi as your computer and scan the QR code. Allow Node through the firewall if asked. The 6-digit sign-in code is printed in the `pnpm dev` terminal.

**On an emulator** (start it first):

```sh
adb reverse tcp:3000 tcp:3000
pnpm --filter @skillpath/mobile exec expo start --android --localhost
```

To point the app at another server, copy `apps/mobile/.env.example` to `apps/mobile/.env`.

## Where job posts come from

The public job-board feeds of Greenhouse, Lever and Ashby, for the companies in [seed/companies.csv](seed/companies.csv). The collector obeys robots.txt and makes at most one request a second to each host. SmartRecruiters is left out because its robots.txt disallows it. LinkedIn, Naukri and Indeed are never collected. Get legal advice before earning revenue from collected data.

These companies are mostly technology firms, so roles in fields such as healthcare and teaching find few posts. Such roles get a list drafted by the model, labelled as such, and users can paste job descriptions.

## Commands

| Command | Does |
| --- | --- |
| `pnpm db:local` | Starts the local database |
| `pnpm dev` | Starts the web app and the worker |
| `pnpm mobile` | Starts the Android app |
| `pnpm collect` | Collects job posts now |
| `pnpm report:coverage` | Shows how many posts match ten non-tech roles |
| `pnpm admin:grant <email>` | Makes a user an admin |
| `pnpm test` | Runs tests (no database or API keys needed) |
| `pnpm lint`, `pnpm typecheck` | Checks the code |
| `pnpm build` | Builds the web app and the Android bundle |
| `pnpm db:generate` | Creates a migration after a schema change |
| `pnpm db:migrate` | Applies migrations to another Postgres |

Two checks use the real model: `pnpm --filter @skillpath/research eval:resolver` and `pnpm --filter @skillpath/core eval:resumes`.

## Layout

```
apps/web                Next.js app and REST API
apps/mobile             Android app (Expo); iOS later
apps/worker             background jobs
packages/api-contract   request and response shapes shared by web and mobile
packages/core           sign-in, resumes, skill path, scheduling, jobs
packages/research       skill and role resolution and research
packages/jobs-data      job post collector
packages/llm            model and embedding adapters
packages/db             database schema and migrations
packages/plugins        interfaces another distribution can implement
packages/distribution   chooses the implementations used here
seed/companies.csv      companies to collect from
```

How the hosted version stays separate: [docs/open-core.md](docs/open-core.md).

## Licence

AGPL-3.0. See [LICENSE](LICENSE).
