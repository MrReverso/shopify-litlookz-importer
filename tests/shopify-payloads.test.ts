import { describe, expect, it } from "vitest";
import {
  selectedProductImages,
  buildVariantImageMap,
} from "@/lib/shopify/media";
import {
  buildProductSetInput,
  buildRemoteMediaInputs,
} from "@/lib/shopify/payloads";
import type { NormalizedProduct } from "@/lib/types";

const product: NormalizedProduct = {
  sourcePlatform: "litlookz",
  sourceAdapterId: "litlookz",
  sourceHostname: "www.litlookzstudio.com",
  sourceUrl: "https://www.litlookzstudio.com/products/sample",
  sourceProductId: "123",
  handle: "sample",
  title: "Sample",
  descriptionHtml: "<p>Sample</p>",
  tags: ["sample"],
  images: [
    { sourceUrl: "https://cdn.example/a.jpg", selected: true, position: 2 },
    { sourceUrl: "https://cdn.example/b.jpg", selected: false, position: 1 },
    { sourceUrl: "https://cdn.example/a.jpg", selected: true, position: 3 },
  ],
  options: [
    { name: "Color", position: 1, values: ["Black"] },
    { name: "Size", position: 2, values: ["S"] },
  ],
  variants: [
    {
      sourceVariantId: "v1",
      title: "Black / S",
      optionValues: { Color: "Black", Size: "S" },
      price: "10.00",
      compareAtPrice: "15.00",
      selected: true,
      available: true,
      imageUrl: "https://cdn.example/a.jpg",
      position: 1,
    },
  ],
};

describe("Shopify payload helpers", () => {
  it("selects, orders, and dedupes product images", () => {
    expect(
      selectedProductImages(product).map((image) => image.originalSource),
    ).toEqual(["https://cdn.example/a.jpg"]);
    expect(buildRemoteMediaInputs(product)).toHaveLength(1);
  });

  it("builds productSet options and variants", () => {
    const input = buildProductSetInput(product, [
      {
        sourceUrl: "https://cdn.example/a.jpg",
        mediaId: "gid://shopify/MediaImage/1",
      },
    ]);
    expect(input.status).toBe("DRAFT");
    expect(input.productOptions[0].values).toEqual([{ name: "Black" }]);
    expect(input.variants[0].optionValues).toEqual([
      { optionName: "Color", name: "Black" },
      { optionName: "Size", name: "S" },
    ]);
    expect(input.variants[0].file).toEqual({
      id: "gid://shopify/MediaImage/1",
    });
    expect(input.files).toEqual([{ id: "gid://shopify/MediaImage/1" }]);
  });

  it("maps variant images to uploaded media", () => {
    expect(
      buildVariantImageMap(product, [
        { sourceUrl: "https://cdn.example/a.jpg", mediaId: "media-1" },
      ]),
    ).toEqual([
      {
        variantPosition: 1,
        imageUrl: "https://cdn.example/a.jpg",
        mediaId: "media-1",
      },
    ]);
  });

  it("leaves variants without a matching image importable", () => {
    const input = buildProductSetInput(
      {
        ...product,
        variants: [
          ...product.variants,
          {
            title: "Black / M",
            optionValues: { Color: "Black", Size: "M" },
            price: "12.00",
            selected: true,
            available: true,
            position: 2,
          },
        ],
      },
      [{ sourceUrl: "https://cdn.example/a.jpg", mediaId: "media-1" }],
    );
    expect(input.variants[1].file).toBeUndefined();
  });
});
