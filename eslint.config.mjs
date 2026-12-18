import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "no-restricted-properties": [
        "error",
        {
          object: "process",
          property: "env",
          message: "Keep environment access in src/lib/env.server.ts.",
        },
      ],
    },
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/lib/env.server.ts"],
  },
  globalIgnores([".next/**", "out/**", "next-env.d.ts"]),
]);
