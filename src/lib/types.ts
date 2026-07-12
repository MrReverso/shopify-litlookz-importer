import { z } from "zod";

export const sizeChartSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("table"),
    title: z.string().optional(),
    unit: z.enum(["cm", "in", "mixed", "unknown"]).optional(),
    headers: z.array(z.string()),
    rows: z.array(z.array(z.string())),
    notes: z.array(z.string()),
    sourceUrl: z.string().url(),
  }),
  z.object({
    type: z.literal("image"),
    title: z.string().optional(),
    imageUrl: z.string().url(),
    localFilePath: z.string().optional(),
    altText: z.string(),
    sourceUrl: z.string().url(),
    shopifyFileId: z.string().optional(),
    shopifyCdnUrl: z.string().url().optional(),
  }),
  z.object({
    type: z.literal("screenshot"),
    title: z.string().optional(),
    localFilePath: z.string(),
    altText: z.string(),
    sourceUrl: z.string().url(),
    shopifyFileId: z.string().optional(),
    shopifyCdnUrl: z.string().url().optional(),
  }),
]);

export type NormalizedSizeChart = z.infer<typeof sizeChartSchema>;

export const normalizedProductSchema = z.object({
  sourcePlatform: z.string().min(1),
  sourceAdapterId: z.string().min(1),
  sourceHostname: z.string().min(1),
  sourceUrl: z.string().url(),
  sourceProductId: z.string().optional(),
  handle: z.string().min(1),
  title: z.string().min(1),
  descriptionHtml: z.string(),
  vendor: z.string().optional(),
  productType: z.string().optional(),
  tags: z.array(z.string()),
  featuredImageUrl: z.string().url().optional(),
  images: z.array(
    z.object({
      sourceUrl: z.string().url(),
      altText: z.string().optional(),
      selected: z.boolean(),
      position: z.number().int().positive(),
    }),
  ),
  options: z.array(
    z.object({
      name: z.string().min(1),
      position: z.number().int().positive(),
      values: z.array(z.string()),
    }),
  ),
  variants: z.array(
    z.object({
      sourceVariantId: z.string().optional(),
      title: z.string(),
      optionValues: z.record(z.string()),
      sku: z.string().optional(),
      barcode: z.string().optional(),
      price: z.string().regex(/^\d+\.\d{2}$/),
      compareAtPrice: z
        .string()
        .regex(/^\d+\.\d{2}$/)
        .optional(),
      selected: z.boolean().default(true),
      available: z.boolean(),
      imageUrl: z.string().url().optional(),
      position: z.number().int().positive(),
    }),
  ),
  sizeChart: sizeChartSchema.optional(),
  sizeChartFingerprint: z.string().optional(),
});

export type NormalizedProduct = z.infer<typeof normalizedProductSchema>;
