# Keeping the open-source and hosted parts separate

This repository is the whole open-source product: web app, worker and mobile app. The hosted service lives in a private repository that includes this one as a Git submodule and adds to it. Nothing here is forked or edited.

## Rules

1. Nothing here imports `@skillpath-cloud/*`. The linter enforces this.
2. Nothing here checks whether it is running as the hosted service.
3. Whatever the hosted service may replace has an interface in `packages/plugins` and a default in `packages/core`.
4. The apps get those implementations from `@skillpath/distribution` only.

## What can be replaced today

| Plug-in | Default | A hosted service might use |
| --- | --- | --- |
| `mailer` | SMTP, or the terminal in development | A managed email provider |
| `authProviders` | None (emailed link only) | Google sign-in on the web |
| `llm`, `embeddings` | Gemini with the installation's key | Its own keys, another provider or request routing |
| `jdSources` | Greenhouse, Lever and Ashby public feeds | Added licensed sources |
| `usage` | A daily research limit from `.env` | Limits per plan |

Later milestones add the interfaces they need (content, notifications). Research itself is not yet replaceable.

## Adding pages to the web app

The private repository builds its web app from a copy of `apps/web` with its own files laid over
it, so `core/` is never edited. To add links, it replaces `apps/web/src/lib/extensions.ts`, which
is the one place the public pages read them from. Keep that file's exports stable.

Admin tools, dashboards and marketing tools live only in the private repository.

## The private repository

```
skillpath-cloud/
  core/                      this repository, as a Git submodule
  packages/
    distribution/            replaces core/packages/distribution
    billing/
  pnpm-workspace.yaml
  package.json
```

`pnpm-workspace.yaml`:

```yaml
packages:
  - core/apps/*
  - core/packages/*
  - "!core/packages/distribution"
  - packages/*
allowBuilds:
  esbuild: true
  sharp: true
```

`packages/distribution/src/index.ts`, with the package named `@skillpath/distribution`:

```ts
import Google from "@auth/core/providers/google";
import { createDefaultPlugins } from "@skillpath/core";
import type { Plugins } from "@skillpath/plugins";

export const plugins: Plugins = {
  ...createDefaultPlugins(),
  authProviders: [Google],
};
```

The package must list `@skillpath/core`, `@skillpath/plugins` and `@auth/core` as dependencies. The root `package.json` needs `typescript`, `@types/node` and `vitest`.

The web app reads `.env` from the private repository's root. The worker reads `core/.env` or ordinary environment variables, so the root `dev` script loads the root file for it: `node --env-file-if-exists=.env ./node_modules/turbo/bin/turbo run dev`.

### Checked so far

With this layout the project installs, type-checks, passes its tests and builds the web app and Android bundle, and the sign-in page shows the added Google button. Running the worker and a real Google sign-in have not been tried in this layout.

## Planned, not built

- **Hosted-only pages** (billing, teams): a separate web app in the private repository, served under the same domain and sharing the database and sign-in.
- **Hosted-only tables:** their own migrations folder, recorded in a separate migrations table.
- **Mobile sign-in providers:** the plug-in above covers the web only.
- **Hosted mobile build:** the same app, with `MOBILE_APP_NAME`, `MOBILE_APP_ID` and `EXPO_PUBLIC_API_URL` set at build time.

## Licensing

The code here is AGPL-3.0. Using it in a closed hosted service, or publishing the app to stores under other terms, relies on you holding the rights to all of it. Require a contributor licence agreement before accepting any outside code, and get legal advice before the first store release.
