# SkillPath

Five minutes a day towards the role you want. "SkillPath" is a working name.

**Status:** milestone M0 (project setup). You can sign in; learning features come in later milestones.

## What you need

- Node 24 and pnpm 12

## Run it

First time only:

```sh
cp .env.example .env     # then fill in AUTH_SECRET
pnpm install
```

Then use two terminals:

```sh
pnpm db:local            # terminal 1: local database
pnpm dev                 # terminal 2: web app and worker, once the database says it is ready
```

Open http://localhost:3000. Enter your email, then copy the sign-in link printed in the `pnpm dev` terminal.

### The database

`pnpm db:local` runs an embedded Postgres ([PGlite](https://pglite.dev)), so there is nothing to install. It applies migrations when it starts and keeps data in `.data/`; delete that folder to start again. It runs one query at a time and is meant for development only.

To use another Postgres with the `vector` extension, such as [Neon](https://neon.tech), set `DATABASE_URL` in `.env`, run `pnpm db:migrate` and skip `pnpm db:local`.

## Run the mobile app

Keep `pnpm dev` running, then in a second terminal:

```sh
pnpm mobile
```

**On a phone:** install Expo Go, join the same Wi-Fi as your computer and scan the QR code. Allow Node through the firewall if asked. The 6-digit sign-in code is printed in the `pnpm dev` terminal.

**On an Android emulator** (start it first):

```sh
adb reverse tcp:3000 tcp:3000
pnpm --filter @skillpath/mobile exec expo start --android --localhost
```

To point the app at another server, copy `apps/mobile/.env.example` to `apps/mobile/.env`.

## Commands

| Command | Does |
| --- | --- |
| `pnpm db:local` | Starts the local database |
| `pnpm dev` | Starts the web app and the worker |
| `pnpm test` | Runs tests (no database or API keys needed) |
| `pnpm lint` | Lints the code |
| `pnpm typecheck` | Checks types |
| `pnpm build` | Builds the web app and the mobile bundles |
| `pnpm mobile` | Starts the mobile app |
| `pnpm db:generate` | Creates a migration after a schema change |
| `pnpm db:migrate` | Applies migrations |

## Layout

```
apps/web                Next.js app and REST API
apps/mobile             Android app (Expo); iOS later
apps/worker             background jobs
packages/api-contract   request and response shapes shared by web and mobile
packages/core           domain logic
packages/db             database schema and migrations
packages/plugins        interfaces another distribution can implement
packages/distribution   chooses the implementations used here
```

How the hosted version stays separate: [docs/open-core.md](docs/open-core.md).

## Licence

AGPL-3.0. See [LICENSE](LICENSE).
