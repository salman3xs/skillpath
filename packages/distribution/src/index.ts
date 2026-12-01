/**
 * The one place where the app is assembled from its parts.
 *
 * This is the open-source version. A hosted service supplies its own package with the same name
 * and leaves this folder out of its pnpm workspace. See docs/open-core.md.
 */
import { createDefaultPlugins } from "@skillpath/core";
import type { Plugins } from "@skillpath/plugins";

export const plugins: Plugins = createDefaultPlugins();
