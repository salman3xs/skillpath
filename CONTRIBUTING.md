# Contributing

## Before your first pull request

Outside contributions are not accepted until a contributor licence agreement (CLA) is in place, so that core code can also be used in the hosted service. Please open an issue first.

## Making a change

1. Agree on behaviour in an issue first. Where it is unclear, choose the simplest option and leave a `TODO(spec):` comment.
2. Run `pnpm lint`, `pnpm typecheck` and `pnpm test` before opening a pull request.
3. After changing `packages/db/src/schema.ts`, run `pnpm db:generate` and commit the new migration. Never edit a migration that has already been released.
4. Never commit `.env` files, API keys or real resumes.

## Boundaries

- Core never imports from the hosted (cloud) code, and never checks which mode it runs in. See [docs/open-core.md](docs/open-core.md).
- The mobile app talks to the server only through the REST API. It never imports server packages.
- LLM calls and crawling run in the worker, not inside web requests.
