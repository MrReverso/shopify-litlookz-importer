import fs from "node:fs/promises";
import path from "node:path";
import { AppError } from "../errors";
import { prisma } from "../prisma";
import { sourceFingerprint } from "../source-url";
import {
  normalizedProductSchema,
  type NormalizedProduct,
  type NormalizedSizeChart,
} from "../types";
import { shopifyGraphql } from "./client";
import { selectedProductImages } from "./media";
import { baseProductMetafields, buildProductSetInput } from "./payloads";

type UserError = { field?: string[]; message: string };

export type ShopifyImportResult = {
  id: string;
  handle: string;
  warnings: string[];
  reused?: boolean;
};

export async function importProductToShopify(
  productInput: unknown,
  collectionTitle?: string,
): Promise<ShopifyImportResult> {
  const product = normalizedProductSchema.parse(productInput);
  const warnings: string[] = [];
  const fingerprint = sourceFingerprint(
    product.sourcePlatform,
    product.sourceUrl,
    product.sourceProductId,
  );
  const existing =
    (await prisma.importedProduct.findUnique({
      where: { sourceFingerprint: fingerprint },
    })) ?? (await findExistingBySourceMetafield(product));
  if (existing) {
    if (collectionTitle)
      await addProductToCollection(existing.shopifyProductId, collectionTitle);
    return {
      id: existing.shopifyProductId,
      handle: existing.shopifyProductHandle,
      warnings: ["Existing Shopify product reused."],
      reused: true,
    };
  }

  const chartFile = await uploadSizeChartIfNeeded(product.sizeChart);
  if (chartFile && product.sizeChart && product.sizeChart.type !== "table") {
    product.sizeChart.shopifyFileId = chartFile.shopifyFileId;
    product.sizeChart.shopifyCdnUrl = chartFile.shopifyCdnUrl;
  }

  const mediaIds = await uploadProductImages(product, warnings);
  const productSetInput = buildProductSetInput(product, mediaIds);
  const data = await shopifyGraphql<{
    productSet: {
      product?: {
        id: string;
        handle: string;
        variants: {
          nodes: Array<{
            id: string;
            selectedOptions: Array<{ name: string; value: string }>;
          }>;
        };
        media: { nodes: Array<{ id: string; alt?: string }> };
      };
      userErrors: UserError[];
    };
  }>(
    `mutation ProductSet($input: ProductSetInput!, $synchronous: Boolean!) {
      productSet(input: $input, synchronous: $synchronous) {
        product {
          id
          handle
          variants(first: 250) { nodes { id selectedOptions { name value } } }
          media(first: 250) { nodes { id alt } }
        }
        userErrors { field message }
      }
    }`,
    { input: productSetInput, synchronous: true },
  );
  assertNoUserErrors(data.productSet.userErrors, "PRODUCT_CREATE_FAILED");
  const shopifyProduct = data.productSet.product;
  if (!shopifyProduct)
    throw new AppError(
      "PRODUCT_CREATE_FAILED",
      "Shopify did not return a product.",
    );

  await attachMetafields(shopifyProduct.id, product, chartFile?.shopifyFileId);
  if (collectionTitle)
    await addProductToCollection(shopifyProduct.id, collectionTitle);

  await prisma.importedProduct.create({
    data: {
      sourceUrl: product.sourceUrl,
      sourceProductId: product.sourceProductId,
      sourceFingerprint: fingerprint,
      shopifyProductId: shopifyProduct.id,
      shopifyProductHandle: shopifyProduct.handle,
    },
  });

  return { id: shopifyProduct.id, handle: shopifyProduct.handle, warnings };
}

async function uploadProductImages(
  product: NormalizedProduct,
  warnings: string[],
) {
  const selected = selectedProductImages(product);
  const mediaIds: string[] = [];
  for (const image of selected) {
    try {
      const file = await fileCreateFromRemote(image.originalSource, image.alt);
      mediaIds.push(file.id);
    } catch (error) {
      warnings.push(
        `Image upload failed for ${image.sourceImageUrl}: ${error instanceof Error ? error.message : "unknown error"}`,
      );
    }
  }
  return mediaIds;
}

async function uploadSizeChartIfNeeded(chart?: NormalizedSizeChart) {
  if (!chart || chart.type === "table") return undefined;
  const asset = await prisma.sizeChartAsset.findFirst({
    where: { type: chart.type, localFilePath: chart.localFilePath },
  });
  if (asset?.shopifyFileId)
    return {
      shopifyFileId: asset.shopifyFileId,
      shopifyCdnUrl: asset.shopifyCdnUrl ?? undefined,
    };
  if (!chart.localFilePath) throw new AppError("SIZE_CHART_UPLOAD_FAILED", "Extracted size chart file is missing a local path.", true);
  const file = await fileCreateFromLocal(chart.localFilePath, chart.altText);
  if (asset) {
    await prisma.sizeChartAsset.update({
      where: { id: asset.id },
      data: { shopifyFileId: file.id, shopifyCdnUrl: file.url },
    });
  }
  return { shopifyFileId: file.id, shopifyCdnUrl: file.url };
}

async function fileCreateFromRemote(originalSource: string, alt?: string) {
  const data = await shopifyGraphql<{
    fileCreate: {
      files: Array<{ id: string; fileStatus?: string; alt?: string }>;
      userErrors: UserError[];
    };
  }>(
    `mutation FileCreate($files: [FileCreateInput!]!) {
      fileCreate(files: $files) {
        files { id fileStatus alt }
        userErrors { field message }
      }
    }`,
    { files: [{ originalSource, alt, contentType: "IMAGE" }] },
  );
  assertNoUserErrors(data.fileCreate.userErrors, "MEDIA_UPLOAD_FAILED");
  const file = data.fileCreate.files[0];
  if (!file)
    throw new AppError(
      "MEDIA_UPLOAD_FAILED",
      "Shopify did not return an uploaded file.",
    );
  return { id: file.id, url: undefined as string | undefined };
}

async function fileCreateFromLocal(localFilePath: string, alt?: string) {
  const bytes = await fs.readFile(localFilePath);
  const filename = path.basename(localFilePath);
  const staged = await shopifyGraphql<{
    stagedUploadsCreate: {
      stagedTargets: Array<{
        url: string;
        resourceUrl: string;
        parameters: Array<{ name: string; value: string }>;
      }>;
      userErrors: UserError[];
    };
  }>(
    `mutation StagedUploadsCreate($input: [StagedUploadInput!]!) {
      stagedUploadsCreate(input: $input) {
        stagedTargets { url resourceUrl parameters { name value } }
        userErrors { field message }
      }
    }`,
    {
      input: [
        {
          filename,
          mimeType: "image/png",
          resource: "FILE",
          httpMethod: "POST",
        },
      ],
    },
  );
  assertNoUserErrors(
    staged.stagedUploadsCreate.userErrors,
    "SIZE_CHART_UPLOAD_FAILED",
  );
  const target = staged.stagedUploadsCreate.stagedTargets[0];
  if (!target)
    throw new AppError(
      "SIZE_CHART_UPLOAD_FAILED",
      "Shopify did not return a staged upload target.",
    );
  const form = new FormData();
  target.parameters.forEach((parameter) =>
    form.append(parameter.name, parameter.value),
  );
  form.append("file", new Blob([bytes]), filename);
  const upload = await fetch(target.url, { method: "POST", body: form });
  if (!upload.ok)
    throw new AppError(
      "SIZE_CHART_UPLOAD_FAILED",
      `Staged upload failed with ${upload.status}.`,
    );
  const file = await fileCreateFromRemote(target.resourceUrl, alt);
  return { ...file, url: target.resourceUrl };
}

async function attachMetafields(
  productId: string,
  product: NormalizedProduct,
  chartFileId?: string,
) {
  const metafields = baseProductMetafields(product).map((metafield) => ({
    ...metafield,
    ownerId: productId,
  }));
  if (chartFileId) {
    metafields.push({
      ownerId: productId,
      namespace: "custom",
      key: "size_chart_file",
      type: "file_reference",
      value: chartFileId,
    });
  }
  const data = await shopifyGraphql<{
    metafieldsSet: { userErrors: UserError[] };
  }>(
    `mutation MetafieldsSet($metafields: [MetafieldsSetInput!]!) {
      metafieldsSet(metafields: $metafields) { userErrors { field message } }
    }`,
    { metafields },
  );
  assertNoUserErrors(data.metafieldsSet.userErrors, "SHOPIFY_USER_ERROR");
}

async function findExistingBySourceMetafield(product: NormalizedProduct) {
  const query = `metafield:custom.import_source_url:'${product.sourceUrl.replaceAll("'", "\\'")}'`;
  const data = await shopifyGraphql<{
    products: { nodes: Array<{ id: string; handle: string }> };
  }>(
    `query ProductsBySource($query: String!) { products(first: 1, query: $query) { nodes { id handle } } }`,
    { query },
  ).catch(() => undefined);
  const productNode = data?.products.nodes[0];
  if (!productNode) return undefined;
  return {
    shopifyProductId: productNode.id,
    shopifyProductHandle: productNode.handle,
  };
}

async function addProductToCollection(productId: string, title: string) {
  const cleanTitle = title.trim();
  if (!cleanTitle) return;
  const existing = await shopifyGraphql<{
    collections: { nodes: Array<{ id: string; title: string }> };
  }>(
    `query Collections($query: String!) { collections(first: 1, query: $query) { nodes { id title } } }`,
    { query: `title:'${cleanTitle.replaceAll("'", "\\'")}'` },
  );
  const collectionId =
    existing.collections.nodes[0]?.id ?? (await createCollection(cleanTitle));
  const data = await shopifyGraphql<{
    collectionAddProducts: { userErrors: UserError[] };
  }>(
    `mutation CollectionAddProducts($id: ID!, $productIds: [ID!]!) {
      collectionAddProducts(id: $id, productIds: $productIds) { userErrors { field message } }
    }`,
    { id: collectionId, productIds: [productId] },
  );
  const nonIdempotentErrors = data.collectionAddProducts.userErrors.filter(
    (error) => !/already/i.test(error.message),
  );
  assertNoUserErrors(nonIdempotentErrors, "COLLECTION_ASSIGN_FAILED");
}

async function createCollection(title: string) {
  const data = await shopifyGraphql<{
    collectionCreate: { collection?: { id: string }; userErrors: UserError[] };
  }>(
    `mutation CollectionCreate($input: CollectionInput!) {
      collectionCreate(input: $input) { collection { id } userErrors { field message } }
    }`,
    { input: { title } },
  );
  assertNoUserErrors(
    data.collectionCreate.userErrors,
    "COLLECTION_CREATE_FAILED",
  );
  const id = data.collectionCreate.collection?.id;
  if (!id)
    throw new AppError(
      "COLLECTION_CREATE_FAILED",
      "Shopify did not return a collection ID.",
    );
  return id;
}

function assertNoUserErrors(errors: UserError[], code: string) {
  if (errors.length)
    throw new AppError(
      code,
      errors.map((error) => error.message).join("; "),
      true,
    );
}
