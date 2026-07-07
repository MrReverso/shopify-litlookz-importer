import { z } from "zod";

export const normalizedProductSchema = z.object({
  sourcePlatform: z.literal("litlookz"),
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
      available: z.boolean(),
      imageUrl: z.string().url().optional(),
      position: z.number().int().positive(),
    }),
  ),
});

export type NormalizedProduct = z.infer<typeof normalizedProductSchema>;

export const productEditSchema = normalizedProductSchema.pick({
  title: true,
  descriptionHtml: true,
  vendor: true,
  productType: true,
  tags: true,
  images: true,
  variants: true,
});

export type ProductEdit = z.infer<typeof productEditSchema>;
