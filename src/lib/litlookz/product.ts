import * as cheerio from "cheerio";
import DOMPurify from "isomorphic-dompurify";
import { z } from "zod";
import { AppError } from "../errors";
import { shopifyMoneyToDecimal } from "../money";
import { safeFetch } from "../security/fetch";
import { productUrlFromHandle } from "../source-url";
import { normalizedProductSchema, type NormalizedProduct } from "../types";

const allowedHosts = new Set(["litlookzstudio.com", "www.litlookzstudio.com"]);

const shopifyProductJsSchema = z.object({
  id: z.union([z.string(), z.number()]).optional(),
  handle: z.string(),
  title: z.string(),
  description: z.string().optional().default(""),
  vendor: z.string().optional(),
  type: z.string().optional(),
  tags: z.union([z.array(z.string()), z.string()]).optional(),
  featured_image: z.string().nullable().optional(),
  images: z
    .array(
      z.union([
        z.string(),
        z.object({ src: z.string().optional(), alt: z.string().optional() }),
      ]),
    )
    .default([]),
  options: z
    .array(
      z.object({
        name: z.string(),
        position: z.number().optional(),
        values: z.array(z.string()).optional(),
      }),
    )
    .default([]),
  variants: z.array(
    z.object({
      id: z.union([z.string(), z.number()]).optional(),
      title: z.string().default("Default Title"),
      options: z.array(z.string()).optional(),
      option1: z.string().nullable().optional(),
      option2: z.string().nullable().optional(),
      option3: z.string().nullable().optional(),
      sku: z.string().nullable().optional(),
      barcode: z.string().nullable().optional(),
      price: z.union([z.string(), z.number()]),
      compare_at_price: z.union([z.string(), z.number(), z.null()]).optional(),
      available: z.boolean().default(true),
      featured_image: z
        .object({ src: z.string().optional() })
        .nullable()
        .optional(),
    }),
  ),
});

export type LitlookzProductJson = z.input<typeof shopifyProductJsSchema>;

export async function extractLitlookzProduct(
  handle: string,
): Promise<NormalizedProduct> {
  const sourceUrl = productUrlFromHandle(handle);
  const response = await safeFetch(`${sourceUrl}.js`, {
    allowedHosts,
    maxBytes: 2_000_000,
  });
  if (!response.ok)
    throw new AppError(
      "PRODUCT_NOT_FOUND",
      `Product JSON returned ${response.status}.`,
      true,
    );
  return normalizeLitlookzProductJson(await response.json(), sourceUrl, {
    adapterId: "litlookz",
    hostname: "www.litlookzstudio.com",
  });
}

export function normalizeLitlookzProductJson(
  input: unknown,
  sourceUrl?: string,
  source?: { adapterId: string; hostname: string },
): NormalizedProduct {
  const parsed = shopifyProductJsSchema.safeParse(input);
  if (!parsed.success)
    throw new AppError("PRODUCT_JSON_INVALID", parsed.error.message, true);

  const product = parsed.data;
  if (product.variants.length === 0) {
    throw new AppError(
      "PRODUCT_JSON_INVALID",
      "Product JSON contains no variants.",
      true,
    );
  }

  const normalizedSourceUrl = sourceUrl ?? productUrlFromHandle(product.handle);
  const options = normalizeOptions(product.options, product.variants);
  const images = product.images.flatMap((image, index) => {
    const sourceUrl = absoluteImageUrl(
      typeof image === "string" ? image : image.src,
    );
    return sourceUrl
      ? [
          {
            sourceUrl,
            altText: typeof image === "string" ? undefined : image.alt,
            selected: true,
            position: index + 1,
          },
        ]
      : [];
  });

  const normalized = normalizedProductSchema.parse({
    sourcePlatform: "litlookz",
    sourceAdapterId: source?.adapterId ?? "litlookz",
    sourceHostname: source?.hostname ?? "www.litlookzstudio.com",
    sourceUrl: normalizedSourceUrl,
    sourceProductId: product.id ? String(product.id) : undefined,
    handle: product.handle,
    title: product.title.trim(),
    descriptionHtml: DOMPurify.sanitize(product.description),
    vendor: product.vendor?.trim() || undefined,
    productType: product.type?.trim() || undefined,
    tags: tagList(product.tags),
    featuredImageUrl: absoluteImageUrl(product.featured_image),
    images,
    options,
    variants: product.variants.map((variant, index) => {
      const optionValues: Record<string, string> = {};
      const sourceOptions = variant.options?.length
        ? variant.options
        : [variant.option1, variant.option2, variant.option3].filter(Boolean);
      sourceOptions.forEach((value, optionIndex) => {
        const name = options[optionIndex]?.name;
        if (name && value) optionValues[name] = value;
      });

      return {
        sourceVariantId: variant.id ? String(variant.id) : undefined,
        title: variant.title,
        optionValues,
        sku: variant.sku || undefined,
        barcode: variant.barcode || undefined,
        price: shopifyMoneyToDecimal(variant.price) ?? "0.00",
        compareAtPrice: shopifyMoneyToDecimal(variant.compare_at_price),
        selected: true,
        available: variant.available,
        imageUrl: absoluteImageUrl(variant.featured_image?.src),
        position: index + 1,
      };
    }),
  });

  if (
    normalized.variants.some(
      (variant) =>
        Object.keys(variant.optionValues).length !== normalized.options.length,
    )
  ) {
    throw new AppError(
      "PRODUCT_JSON_INVALID",
      "Variant option values do not match product options.",
      true,
    );
  }

  return normalized;
}

function normalizeOptions(
  options: Array<{ name: string; position?: number; values?: string[] }>,
  variants: Array<{
    options?: string[];
    option1?: string | null;
    option2?: string | null;
    option3?: string | null;
  }>,
) {
  const optionCount = Math.max(
    options.length,
    ...variants.map(
      (variant) =>
        variant.options?.length ??
        [variant.option1, variant.option2, variant.option3].filter(Boolean)
          .length,
    ),
  );
  return Array.from({ length: optionCount }, (_, index) => {
    const option = options[index];
    const values = uniqueInOrder([
      ...(option?.values ?? []),
      ...variants
        .map(
          (variant) =>
            variant.options?.[index] ??
            [variant.option1, variant.option2, variant.option3][index],
        )
        .filter((value): value is string => Boolean(value)),
    ]);
    return {
      name:
        option?.name?.trim() || (index === 0 ? "Title" : `Option ${index + 1}`),
      position: option?.position ?? index + 1,
      values,
    };
  });
}

function uniqueInOrder(values: string[]) {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const clean = value.trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      result.push(clean);
    }
  }
  return result;
}

function absoluteImageUrl(src?: string | null) {
  if (!src) return undefined;
  if (src.startsWith("//")) return `https:${src}`;
  if (src.startsWith("https://")) return src;
  if (src.startsWith("/")) return `https://www.litlookzstudio.com${src}`;
  return undefined;
}

function tagList(tags: string[] | string | undefined) {
  if (Array.isArray(tags)) return tags.map((tag) => tag.trim()).filter(Boolean);
  return (tags ?? "")
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
}

export async function inspectProductHtml(
  sourceUrl: string,
  handle: string,
): Promise<NormalizedProduct> {
  const response = await safeFetch(sourceUrl, {
    allowedHosts,
    maxBytes: 2_000_000,
  });
  if (!response.ok)
    throw new AppError(
      "PRODUCT_NOT_FOUND",
      `Product page returned ${response.status}.`,
      true,
    );
  const html = await response.text();
  const $ = cheerio.load(html);
  const title =
    $("meta[property='og:title']").attr("content") ??
    $("h1").first().text().trim();
  if (!title)
    throw new AppError(
      "PRODUCT_NOT_FOUND",
      "Could not find product title.",
      true,
    );
  const image = absoluteImageUrl(
    $("meta[property='og:image']").attr("content"),
  );
  throw new AppError(
    "PRODUCT_JSON_INVALID",
    `Structured product JSON unavailable for ${handle}; found HTML title "${title}"${image ? " and an image" : ""}, but variants/prices require the product JSON endpoint.`,
    true,
  );
}
