import type { NormalizedProduct } from "../types";

export type SelectedMediaInput = {
  originalSource: string;
  alt?: string;
  sourceImageUrl: string;
  position: number;
};

export function selectedProductImages(
  product: NormalizedProduct,
): SelectedMediaInput[] {
  const seen = new Set<string>();
  return product.images
    .filter((image) => image.selected)
    .sort((a, b) => a.position - b.position)
    .flatMap((image) => {
      const url = normalizeHttpsImageUrl(image.sourceUrl);
      if (!url || seen.has(url)) return [];
      seen.add(url);
      return [
        {
          originalSource: url,
          alt: image.altText,
          sourceImageUrl: image.sourceUrl,
          position: image.position,
        },
      ];
    });
}

export function buildVariantImageMap(
  product: NormalizedProduct,
  uploadedMedia: Array<{ sourceUrl: string; mediaId: string }>,
) {
  const bySource = new Map(
    uploadedMedia.map((media) => [
      normalizeHttpsImageUrl(media.sourceUrl),
      media.mediaId,
    ]),
  );
  return product.variants.flatMap((variant) => {
    const imageUrl = normalizeHttpsImageUrl(variant.imageUrl);
    const mediaId = imageUrl ? bySource.get(imageUrl) : undefined;
    return mediaId && variant.sourceVariantId
      ? [{ sourceVariantId: variant.sourceVariantId, mediaId }]
      : [];
  });
}

export function normalizeHttpsImageUrl(input?: string) {
  if (!input) return undefined;
  if (input.startsWith("//")) return `https:${input}`;
  if (input.startsWith("https://")) return input;
  return undefined;
}
