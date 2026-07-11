import { z } from "zod";
import { AppError } from "./errors";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1).default("file:./dev.db"),
  SHOPIFY_STORE_DOMAIN: z.string().min(1).optional(),
  SHOPIFY_ADMIN_ACCESS_TOKEN: z.string().min(1).optional(),
  SHOPIFY_CLIENT_ID: z.string().min(1).optional(),
  SHOPIFY_CLIENT_SECRET: z.string().min(1).optional(),
  SHOPIFY_API_VERSION: z.string().default("2026-07"),
  IMPORT_CONCURRENCY: z.coerce.number().int().min(1).max(4).default(1),
  EXTRACTION_CONCURRENCY: z.coerce.number().int().min(1).max(6).default(3),
  SHOPIFY_IMPORT_CONCURRENCY: z.coerce.number().int().min(1).max(3).default(1),
  PLAYWRIGHT_MAX_PAGES: z.coerce.number().int().min(1).max(4).default(2),
  PLAYWRIGHT_HEADLESS: z
    .string()
    .default("true")
    .transform((value) => value !== "false"),
});

export const env = envSchema.parse(process.env);

export function requireShopifyEnv() {
  const result = envSchema
    .extend({
      SHOPIFY_STORE_DOMAIN: z.string().min(1),
    })
    .superRefine((value, context) => {
      const hasLegacyToken = Boolean(value.SHOPIFY_ADMIN_ACCESS_TOKEN);
      const hasClientCredentials = Boolean(
        value.SHOPIFY_CLIENT_ID && value.SHOPIFY_CLIENT_SECRET,
      );
      if (!hasLegacyToken && !hasClientCredentials) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "Set SHOPIFY_CLIENT_ID and SHOPIFY_CLIENT_SECRET for a Dev Dashboard app, or SHOPIFY_ADMIN_ACCESS_TOKEN for a legacy custom app.",
        });
      }
    })
    .safeParse(process.env);
  if (!result.success) {
    throw new AppError(
      "SHOPIFY_CONFIG_INVALID",
      result.error.issues.map((issue) => issue.message).join(" "),
      true,
    );
  }
  return result.data;
}
