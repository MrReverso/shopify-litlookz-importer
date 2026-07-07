import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { normalizeLitlookzProductJson } from "@/lib/litlookz/product";

describe("Litlookz product normalization", () => {
  it("derives options, variants, prices, and images from realistic Ajax JSON", () => {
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

    expect(product.descriptionHtml).not.toContain("<script");
    expect(product.options).toEqual([
      { name: "Color", position: 1, values: ["Black", "Ivory"] },
      { name: "Size", position: 2, values: ["XS", "S", "M"] },
    ]);
    expect(product.images.map((image) => image.sourceUrl)).toEqual([
      "https://www.litlookzstudio.com/cdn/shop/files/front.jpg",
      "https://www.litlookzstudio.com/cdn/shop/files/back.jpg",
    ]);
    expect(product.variants[0]).toMatchObject({
      sourceVariantId: "111",
      optionValues: { Color: "Black", Size: "XS" },
      price: "29.99",
      compareAtPrice: "49.99",
      selected: true,
    });
    expect(product.variants[1].price).toBe("34.99");
    expect(product.variants[0].sku).toBeUndefined();
  });

  it("fails instead of manufacturing a fake default variant", () => {
    expect(() =>
      normalizeLitlookzProductJson({ handle: "x", title: "X", variants: [] }),
    ).toThrow(/no variants/i);
  });
});
