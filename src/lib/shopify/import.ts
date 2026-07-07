import { prisma } from "../prisma";
import { sourceFingerprint } from "../source-url";
import { normalizedProductSchema, type NormalizedProduct, type NormalizedSizeChart } from "../types";
import { AppError } from "../errors";
import { shopifyGraphql } from "./client";

type ProductCreateData = {
  productCreate: {
    product?: { id: string; handle: string };
    userErrors: Array<{ field?: string[]; message: string }>;
  };
};

type CollectionData = {
  collections: { nodes: Array<{ id: string; title: string }> };
};

export async function importProductToShopify(productInput: unknown, collectionTitle?: string) {
  const product = normalizedProductSchema.parse(productInput);
  const fingerprint = sourceFingerprint(product.sourcePlatform, product.sourceUrl, product.sourceProductId);
  const existing = await prisma.importedProduct.findUnique({ where: { sourceFingerprint: fingerprint } });
  if (existing) {
    if (collectionTitle) await addProductToCollection(existing.shopifyProductId, collectionTitle);
    throw new AppError("DUPLICATE_PRODUCT", "This product was already imported. It was skipped to avoid a duplicate.", true);
  }

  const data = await shopifyGraphql<ProductCreateData>(
    `mutation ProductCreate($input: ProductInput!) {
      productCreate(input: $input) {
        product { id handle }
        userErrors { field message }
      }
    }`,
    {
      input: {
        title: product.title,
        descriptionHtml: product.descriptionHtml,
        vendor: product.vendor,
        productType: product.productType,
        tags: product.tags,
        status: "DRAFT",
        metafields: productMetafields(product)
      }
    }
  );
  assertNoUserErrors(data.productCreate.userErrors, "PRODUCT_CREATE_FAILED");
  const shopifyProduct = data.productCreate.product;
  if (!shopifyProduct) throw new AppError("PRODUCT_CREATE_FAILED", "Shopify did not return a product.");

  await createVariants(shopifyProduct.id, product);
  if (collectionTitle) await addProductToCollection(shopifyProduct.id, collectionTitle);

  await prisma.importedProduct.create({
    data: {
      sourceUrl: product.sourceUrl,
      sourceProductId: product.sourceProductId,
      sourceFingerprint: fingerprint,
      shopifyProductId: shopifyProduct.id,
      shopifyProductHandle: shopifyProduct.handle
    }
  });

  return shopifyProduct;
}

function productMetafields(product: NormalizedProduct) {
  const fields = [
    { namespace: "custom", key: "import_source_url", type: "url", value: product.sourceUrl },
    { namespace: "custom", key: "import_source_platform", type: "single_line_text_field", value: product.sourcePlatform },
    { namespace: "custom", key: "size_chart_status", type: "single_line_text_field", value: product.sizeChart ? product.sizeChart.type.toUpperCase() : "NOT_FOUND" }
  ];
  if (product.sourceProductId) {
    fields.push({ namespace: "custom", key: "import_source_product_id", type: "single_line_text_field", value: product.sourceProductId });
  }
  if (product.sizeChart) {
    fields.push({ namespace: "custom", key: "size_chart_data", type: "json", value: JSON.stringify(publicChartData(product.sizeChart)) });
  }
  return fields;
}

function publicChartData(chart: NormalizedSizeChart) {
  if (chart.type === "table") return chart;
  const { localFilePath: _localFilePath, ...safe } = chart;
  return safe;
}

async function createVariants(productId: string, product: NormalizedProduct) {
  if (product.variants.length === 0) return;
  const data = await shopifyGraphql<{ productVariantsBulkCreate: { userErrors: Array<{ field?: string[]; message: string }> } }>(
    `mutation ProductVariantsBulkCreate($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
      productVariantsBulkCreate(productId: $productId, variants: $variants) {
        userErrors { field message }
      }
    }`,
    {
      productId,
      variants: product.variants.map((variant) => ({
        price: variant.price,
        compareAtPrice: variant.compareAtPrice,
        barcode: variant.barcode,
        inventoryItem: { sku: variant.sku },
        optionValues: Object.entries(variant.optionValues).map(([optionName, name]) => ({ optionName, name }))
      }))
    }
  );
  assertNoUserErrors(data.productVariantsBulkCreate.userErrors, "VARIANT_CREATE_FAILED");
}

async function addProductToCollection(productId: string, title: string) {
  const existing = await shopifyGraphql<CollectionData>(
    `query Collections($query: String!) { collections(first: 1, query: $query) { nodes { id title } } }`,
    { query: `title:'${title.replaceAll("'", "\\'")}'` }
  );
  const collectionId = existing.collections.nodes[0]?.id ?? (await createCollection(title));
  const data = await shopifyGraphql<{ collectionAddProducts: { userErrors: Array<{ field?: string[]; message: string }> } }>(
    `mutation CollectionAddProducts($id: ID!, $productIds: [ID!]!) {
      collectionAddProducts(id: $id, productIds: $productIds) { userErrors { field message } }
    }`,
    { id: collectionId, productIds: [productId] }
  );
  assertNoUserErrors(data.collectionAddProducts.userErrors, "COLLECTION_ASSIGN_FAILED");
}

async function createCollection(title: string) {
  const data = await shopifyGraphql<{ collectionCreate: { collection?: { id: string }; userErrors: Array<{ message: string; field?: string[] }> } }>(
    `mutation CollectionCreate($input: CollectionInput!) {
      collectionCreate(input: $input) { collection { id } userErrors { field message } }
    }`,
    { input: { title } }
  );
  assertNoUserErrors(data.collectionCreate.userErrors, "COLLECTION_CREATE_FAILED");
  const id = data.collectionCreate.collection?.id;
  if (!id) throw new AppError("COLLECTION_CREATE_FAILED", "Shopify did not return a collection ID.");
  return id;
}

function assertNoUserErrors(errors: Array<{ field?: string[]; message: string }>, code: string) {
  if (errors.length) throw new AppError(code, errors.map((error) => error.message).join("; "), true);
}
