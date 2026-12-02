import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/.next/**",
      "**/.turbo/**",
      "**/.expo/**",
      "**/dist/**",
      "apps/web/public/**",
      "**/next-env.d.ts",
      "**/expo-env.d.ts",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      // The open core must never depend on the hosted service.
      "no-restricted-imports": ["error", { patterns: ["@skillpath-cloud/*"] }],
    },
  },
  {
    // The mobile app ships to users' devices, so it must not pull in server code.
    files: ["apps/mobile/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            "@skillpath-cloud/*",
            "@skillpath/core",
            "@skillpath/db",
            "@skillpath/distribution",
          ],
        },
      ],
    },
  },
  {
    files: ["**/*.{js,mjs}"],
    languageOptions: { globals: { process: "readonly", console: "readonly" } },
  },
);
