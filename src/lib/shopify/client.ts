import { requireShopifyEnv } from "../env";
import { AppError } from "../errors";
import { z } from "zod";

type GraphQlResponse<T> = {
  data?: T;
  errors?: Array<{ message: string; extensions?: Record<string, unknown> }>;
};

const tokenResponseSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().int().positive(),
});

let cachedToken: string | undefined;
let cachedTokenExpiresAt = 0;

export async function shopifyGraphql<T>(
  query: string,
  variables?: Record<string, unknown>,
): Promise<T> {
  const config = requireShopifyEnv();
  let response = await executeGraphqlRequest(
    config,
    query,
    variables,
    await getShopifyAccessToken(config),
  );

  if (
    (response.status === 401 || response.status === 403) &&
    config.SHOPIFY_CLIENT_ID &&
    config.SHOPIFY_CLIENT_SECRET
  ) {
    clearCachedToken();
    response = await executeGraphqlRequest(
      config,
      query,
      variables,
      await getShopifyAccessToken(config),
    );
  }

  if (response.status === 401 || response.status === 403) {
    throw new AppError(
      "SHOPIFY_AUTH_FAILED",
      "Shopify rejected the app credentials, installation, or scopes.",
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

type ShopifyConfig = ReturnType<typeof requireShopifyEnv>;

async function executeGraphqlRequest(
  config: ShopifyConfig,
  query: string,
  variables: Record<string, unknown> | undefined,
  accessToken: string,
) {
  return fetch(
    `https://${config.SHOPIFY_STORE_DOMAIN}/admin/api/${config.SHOPIFY_API_VERSION}/graphql.json`,
    {
      method: "POST",
      headers: {
        "X-Shopify-Access-Token": accessToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query, variables }),
    },
  );
}

async function getShopifyAccessToken(config: ShopifyConfig) {
  if (config.SHOPIFY_ADMIN_ACCESS_TOKEN)
    return config.SHOPIFY_ADMIN_ACCESS_TOKEN;
  if (cachedToken && Date.now() < cachedTokenExpiresAt - 60_000)
    return cachedToken;

  const response = await fetch(
    `https://${config.SHOPIFY_STORE_DOMAIN}/admin/oauth/access_token`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: config.SHOPIFY_CLIENT_ID ?? "",
        client_secret: config.SHOPIFY_CLIENT_SECRET ?? "",
      }),
    },
  );
  if (!response.ok) {
    throw new AppError(
      "SHOPIFY_AUTH_FAILED",
      `Shopify could not issue an access token (HTTP ${response.status}). Check that the app is installed on this store and the Client ID and secret are correct.`,
      true,
    );
  }
  const token = tokenResponseSchema.parse(await response.json());
  cachedToken = token.access_token;
  cachedTokenExpiresAt = Date.now() + token.expires_in * 1000;
  return cachedToken;
}

function clearCachedToken() {
  cachedToken = undefined;
  cachedTokenExpiresAt = 0;
}

export async function testShopifyConnection() {
  const data = await shopifyGraphql<{
    shop: { name: string; myshopifyDomain: string };
    currentAppInstallation: { accessScopes: Array<{ handle: string }> };
  }>(`query {
    shop { name myshopifyDomain }
    currentAppInstallation { accessScopes { handle } }
  }`);
  const scopes = data.currentAppInstallation.accessScopes.map(
    (scope) => scope.handle,
  );
  const required = ["write_products", "write_files"];
  const missing = required.filter((scope) => !scopes.includes(scope));
  if (missing.length) {
    throw new AppError(
      "SHOPIFY_SCOPES_MISSING",
      `Shopify is connected, but the installed app is missing required scopes: ${missing.join(", ")}. Add the scopes to a new app version, release it, and update the installation.`,
      true,
    );
  }
  return { ...data.shop, scopes };
}
