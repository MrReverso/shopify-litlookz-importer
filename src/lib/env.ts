import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1).default("file:./dev.db"),
  SHOPIFY_STORE_DOMAIN: z.string().min(1).optional(),
  SHOPIFY_ADMIN_ACCESS_TOKEN: z.string().min(1).optional(),
  SHOPIFY_API_VERSION: z.string().default("2026-07"),
  IMPORT_CONCURRENCY: z.coerce.number().int().min(1).max(4).default(1),
  PLAYWRIGHT_MAX_PAGES: z.coerce.number().int().min(1).max(4).default(2),
  PLAYWRIGHT_HEADLESS: z
    .string()
    .default("true")
    .transform((value) => value !== "false"),
});

export const env = envSchema.parse(process.env);

export function requireShopifyEnv() {
  const parsed = envSchema
    .extend({
      SHOPIFY_STORE_DOMAIN: z.string().min(1),
      SHOPIFY_ADMIN_ACCESS_TOKEN: z.string().min(1),
    })
    .parse(process.env);
  return parsed;
}
