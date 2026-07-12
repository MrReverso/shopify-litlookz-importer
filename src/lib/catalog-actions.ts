import { z } from "zod";
import { addMoney, multiplyMoney, roundTo99 } from "./money";
import { normalizedProductSchema, type NormalizedProduct } from "./types";

export const bulkCatalogActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("select"), selected: z.boolean() }),
  z.object({
    action: z.literal("price"),
    operation: z.enum([
      "multiply",
      "add",
      "round99",
      "compare",
      "clearCompare",
    ]),
    value: z.string().trim().optional(),
  }),
]);

export type BulkCatalogAction = z.infer<typeof bulkCatalogActionSchema>;

export function applyCatalogPriceAction(
  input: unknown,
  action: Extract<BulkCatalogAction, { action: "price" }>,
): NormalizedProduct {
  const product = normalizedProductSchema.parse(input);
  const value = action.value ?? "";

  return {
    ...product,
    variants: product.variants.map((variant) => {
      const price =
        action.operation === "multiply"
          ? multiplyMoney(variant.price, value)
          : action.operation === "add"
            ? addMoney(variant.price, value)
            : action.operation === "round99"
              ? roundTo99(variant.price)
              : variant.price;

      return {
        ...variant,
        price,
        compareAtPrice:
          action.operation === "compare"
            ? multiplyMoney(price, value)
            : action.operation === "clearCompare"
              ? undefined
              : variant.compareAtPrice,
      };
    }),
  };
}
