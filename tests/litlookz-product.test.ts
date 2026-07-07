import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { normalizeLitlookzProductJson } from "@/lib/litlookz/product";

describe("Litlookz product normalization", () => {
  it("normalizes Shopify product .js data", () => {
    const fixture = JSON.parse(
      fs.readFileSync(
        path.join(__dirname, "fixtures/litlookz-product-js.json"),
        "utf8",
      ),
    );
    const product = normalizeLitlookzProductJson(
      fixture,
      "https://www.litlookzstudio.com/products/sample-dress",
    );

    expect(product.sourcePlatform).toBe("litlookz");
    expect(product.sourceProductId).toBe("123456789");
    expect(product.title).toBe("Sample Dress");
    expect(product.images).toHaveLength(2);
    expect(product.featuredImageUrl).toBe(
      "https://www.litlookzstudio.com/cdn/shop/files/sample-front.jpg",
    );
    expect(product.options).toEqual([
      { name: "Color", position: 1, values: ["Black", "Ivory"] },
      { name: "Size", position: 2, values: ["S", "M"] },
    ]);
    expect(product.variants[0]).toMatchObject({
      sourceVariantId: "111",
      title: "Black / S",
      optionValues: { Color: "Black", Size: "S" },
      sku: "SAMPLE-BLK-S",
      price: "29.99",
      compareAtPrice: "49.99",
      available: true,
    });
  });

  it("rejects invalid product JSON", () => {
    expect(() =>
      normalizeLitlookzProductJson({ title: "Missing handle" }),
    ).toThrow(/PRODUCT_JSON_INVALID|Required/);
  });
});
