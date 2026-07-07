import { describe, expect, it } from "vitest";
import { normalizedProductSchema } from "@/lib/types";

describe("normalized product schema", () => {
  it("validates the shared product shape", () => {
    const product = normalizedProductSchema.parse({
      sourcePlatform: "litlookz",
      sourceUrl: "https://www.litlookzstudio.com/products/sample",
      sourceProductId: "123",
      handle: "sample",
      title: "Sample Dress",
      descriptionHtml: "<p>Sample product.</p>",
      vendor: "Litlookz Studio",
      productType: "Dress",
      tags: ["dress"],
      featuredImageUrl:
        "https://www.litlookzstudio.com/cdn/shop/files/sample.jpg",
      images: [
        {
          sourceUrl: "https://www.litlookzstudio.com/cdn/shop/files/sample.jpg",
          selected: true,
          position: 1,
        },
      ],
      options: [
        { name: "Color", position: 1, values: ["Black", "White"] },
        { name: "Size", position: 2, values: ["S", "M"] },
      ],
      variants: [
        {
          sourceVariantId: "456",
          title: "Black / S",
          optionValues: { Color: "Black", Size: "S" },
          sku: "SAMPLE-BLK-S",
          price: "29.99",
          compareAtPrice: "39.99",
          available: true,
          position: 1,
        },
      ],
    });

    expect(product.variants[0].optionValues).toEqual({
      Color: "Black",
      Size: "S",
    });
  });
});
