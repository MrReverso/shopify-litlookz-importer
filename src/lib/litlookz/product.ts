import * as cheerio from "cheerio";
import DOMPurify from "isomorphic-dompurify";
import { z } from "zod";
import { AppError } from "../errors";
import { shopifyCentsOrDecimalToDecimal } from "../money";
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
  images: z.array(z.string()).default([]),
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
  const jsUrl = `${sourceUrl}.js`;
  const response = await safeFetch(jsUrl, {
    allowedHosts,
    maxBytes: 2_000_000,
  });
  if (!response.ok) return extractProductFromHtml(sourceUrl, handle);
  return normalizeLitlookzProductJson(await response.json(), sourceUrl);
}

export function normalizeLitlookzProductJson(
  input: unknown,
  sourceUrl?: string,
): NormalizedProduct {
  const json = shopifyProductJsSchema.safeParse(input);
  if (!json.success)
    throw new AppError("PRODUCT_JSON_INVALID", json.error.message, true);

  const product = json.data;
  const normalizedSourceUrl = sourceUrl ?? productUrlFromHandle(product.handle);
  const options = product.options.map((option, index) => ({
    name: option.name,
    position: option.position ?? index + 1,
    values: option.values ?? [],
  }));
  const images = product.images
    .map((src, index) => ({
      sourceUrl: absoluteImageUrl(src) ?? src,
      selected: true,
      position: index + 1,
    }))
    .filter((image) => image.sourceUrl.startsWith("https://"));

  return normalizedProductSchema.parse({
    sourcePlatform: "litlookz",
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
      [variant.option1, variant.option2, variant.option3].forEach(
        (value, optionIndex) => {
          const name = options[optionIndex]?.name;
          if (name && value) optionValues[name] = value;
        },
      );

      return {
        sourceVariantId: variant.id ? String(variant.id) : undefined,
        title: variant.title,
        optionValues,
        sku: variant.sku ?? undefined,
        barcode: variant.barcode ?? undefined,
        price: shopifyCentsOrDecimalToDecimal(variant.price) ?? "0.00",
        compareAtPrice: shopifyCentsOrDecimalToDecimal(
          variant.compare_at_price,
        ),
        available: variant.available,
        imageUrl: absoluteImageUrl(variant.featured_image?.src),
        position: index + 1,
      };
    }),
  });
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

async function extractProductFromHtml(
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
  const descriptionHtml = DOMPurify.sanitize(
    $("[itemprop='description'], .product__description").first().html() ?? "",
  );
  const image = absoluteImageUrl(
    $("meta[property='og:image']").attr("content"),
  );
  if (!title)
    throw new AppError(
      "PRODUCT_NOT_FOUND",
      "Could not find product title.",
      true,
    );

  return normalizedProductSchema.parse({
    sourcePlatform: "litlookz",
    sourceUrl,
    handle,
    title,
    descriptionHtml,
    tags: [],
    featuredImageUrl: image,
    images: image ? [{ sourceUrl: image, selected: true, position: 1 }] : [],
    options: [{ name: "Title", position: 1, values: ["Default Title"] }],
    variants: [
      {
        title: "Default Title",
        optionValues: { Title: "Default Title" },
        price: "0.00",
        available: true,
        position: 1,
      },
    ],
  });
}
