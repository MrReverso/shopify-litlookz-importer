import type { NormalizedProduct } from "../types";
import { selectedProductImages } from "./media";

export function buildProductSetInput(
  product: NormalizedProduct,
  mediaIds: string[] = [],
) {
  const selectedVariants = product.variants.filter(
    (variant) => variant.selected !== false,
  );
  return {
    title: product.title,
    descriptionHtml: product.descriptionHtml,
    vendor: product.vendor,
    productType: product.productType,
    tags: product.tags,
    status: "DRAFT",
    productOptions: product.options
      .sort((a, b) => a.position - b.position)
      .map((option) => ({
        name: option.name,
        position: option.position,
        values: option.values.map((name) => ({ name })),
      })),
    variants: selectedVariants
      .sort((a, b) => a.position - b.position)
      .map((variant) => ({
        optionValues: Object.entries(variant.optionValues).map(
          ([optionName, name]) => ({ optionName, name }),
        ),
        price: variant.price,
        compareAtPrice: variant.compareAtPrice,
        barcode: variant.barcode,
        sku: variant.sku,
        position: variant.position,
      })),
    files: mediaIds.map((id) => ({ id })),
    metafields: baseProductMetafields(product),
  };
}

export function buildRemoteMediaInputs(product: NormalizedProduct) {
  return selectedProductImages(product).map((image) => ({
    originalSource: image.originalSource,
    alt: image.alt,
    mediaContentType: "IMAGE",
  }));
}

export function baseProductMetafields(product: NormalizedProduct) {
  const metafields = [
    {
      namespace: "custom",
      key: "import_source_url",
      type: "url",
      value: product.sourceUrl,
    },
    {
      namespace: "custom",
      key: "import_source_platform",
      type: "single_line_text_field",
      value: product.sourcePlatform,
    },
    {
      namespace: "custom",
      key: "size_chart_status",
      type: "single_line_text_field",
      value: product.sizeChart
        ? product.sizeChart.type.toUpperCase()
        : "NOT_FOUND",
    },
  ];
  if (product.sourceProductId) {
    metafields.push({
      namespace: "custom",
      key: "import_source_product_id",
      type: "single_line_text_field",
      value: product.sourceProductId,
    });
  }
  if (product.sizeChart) {
    const safeChart =
      product.sizeChart.type === "table"
        ? product.sizeChart
        : { ...product.sizeChart, localFilePath: undefined };
    metafields.push({
      namespace: "custom",
      key: "size_chart_data",
      type: "json",
      value: JSON.stringify(safeChart),
    });
  }
  return metafields;
}
