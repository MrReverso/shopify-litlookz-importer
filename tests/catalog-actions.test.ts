import { describe, expect, it } from "vitest";
import { applyCatalogPriceAction } from "@/lib/catalog-actions";
import productFixture from "./fixtures/product-normalized.json";

describe("catalog bulk pricing", () => {
  it("multiplies every variant price without mutating the source product", () => {
    const source = structuredClone(productFixture);
    const result = applyCatalogPriceAction(source, {
      action: "price",
      operation: "multiply",
      value: "2",
    });

    expect(result.variants.map((variant) => variant.price)).toEqual(["59.98"]);
    expect(source.variants[0].price).toBe("29.99");
  });

  it("sets and clears compare-at prices across a catalog product", () => {
    const withCompare = applyCatalogPriceAction(productFixture, {
      action: "price",
      operation: "compare",
      value: "1.5",
    });
    expect(withCompare.variants[0].compareAtPrice).toBe("44.99");

    const cleared = applyCatalogPriceAction(withCompare, {
      action: "price",
      operation: "clearCompare",
    });
    expect(cleared.variants.every((variant) => !variant.compareAtPrice)).toBe(
      true,
    );
  });

  it("rejects invalid pricing factors before any database update", () => {
    expect(() =>
      applyCatalogPriceAction(productFixture, {
        action: "price",
        operation: "multiply",
        value: "0",
      }),
    ).toThrow();
  });
});
