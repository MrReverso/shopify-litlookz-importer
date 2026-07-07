import { FlatCompat } from "@eslint/eslintrc";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const compat = new FlatCompat({
  baseDirectory: dirname(fileURLToPath(import.meta.url)),
});

const config = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "prisma/dev.db",
      "tmp/**",
      "downloads/**",
      "screenshots/**",
    ],
    rules: {
      "@next/next/no-img-element": "off",
    },
  },
];

export default config;
