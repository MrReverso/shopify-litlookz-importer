import { requireShopifyEnv } from "../env";
import { AppError } from "../errors";

type GraphQlResponse<T> = {
  data?: T;
  errors?: Array<{ message: string; extensions?: Record<string, unknown> }>;
};

export async function shopifyGraphql<T>(
  query: string,
  variables?: Record<string, unknown>,
): Promise<T> {
  const env = requireShopifyEnv();
  const response = await fetch(
    `https://${env.SHOPIFY_STORE_DOMAIN}/admin/api/${env.SHOPIFY_API_VERSION}/graphql.json`,
    {
      method: "POST",
      headers: {
        "X-Shopify-Access-Token": env.SHOPIFY_ADMIN_ACCESS_TOKEN,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query, variables }),
    },
  );

  if (response.status === 401 || response.status === 403) {
    throw new AppError(
      "SHOPIFY_AUTH_FAILED",
      "Shopify rejected the Admin API token or scopes.",
      true,
    );
  }
  if (response.status === 429) {
    throw new AppError(
      "SHOPIFY_THROTTLED",
      "Shopify API throttled the request.",
    );
  }
  if (!response.ok)
    throw new AppError(
      "SHOPIFY_GRAPHQL_ERROR",
      `Shopify returned HTTP ${response.status}.`,
    );

  const payload = (await response.json()) as GraphQlResponse<T>;
  if (payload.errors?.length) {
    throw new AppError(
      "SHOPIFY_GRAPHQL_ERROR",
      payload.errors.map((error) => error.message).join("; "),
    );
  }
  if (!payload.data)
    throw new AppError("SHOPIFY_GRAPHQL_ERROR", "Shopify returned no data.");
  return payload.data;
}

export async function testShopifyConnection() {
  const data = await shopifyGraphql<{
    shop: { name: string; myshopifyDomain: string };
  }>(`query { shop { name myshopifyDomain } }`);
  return data.shop;
}
