import { existsSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

/**
 * The outermost pnpm workspace. That is this repository, or the repository that includes it
 * as a submodule (see docs/open-core.md).
 */
function workspaceRoot(from: string): string {
  let root = from;
  for (let dir = from; ; dir = path.dirname(dir)) {
    if (existsSync(path.join(dir, "pnpm-workspace.yaml"))) root = dir;
    if (dir === path.dirname(dir)) return root;
  }
}

const rootDir = workspaceRoot(process.cwd());

// One .env file at the workspace root serves web, worker and migrations.
const envFile = path.join(rootDir, ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile);

// Sign-in links are built from this address, not from request headers.
process.env.AUTH_URL ||= process.env.APP_URL || "http://localhost:3000";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@skillpath/api-contract",
    "@skillpath/core",
    "@skillpath/db",
    "@skillpath/distribution",
    "@skillpath/jobs-data",
    "@skillpath/llm",
    "@skillpath/plugins",
    "@skillpath/research",
  ],
  turbopack: { root: rootDir },
  // Resumes may be up to 5 MB, plus the form around them.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
};

export default nextConfig;
