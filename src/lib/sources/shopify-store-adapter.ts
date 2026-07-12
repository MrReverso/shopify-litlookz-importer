import { AppError } from "../errors";
import { normalizeLitlookzProductJson } from "../litlookz/product";
import { normalizeSourceUrl } from "../source-url";
import { safeFetch } from "../security/fetch";
import type { NormalizedProduct } from "../types";
import type { ParsedSourceUrl, SourceAdapter } from "./types";

export class ShopifyStoreAdapter implements SourceAdapter {
  constructor(
    public readonly id: string,
    private readonly hostnames: string[],
  ) {}

  canHandle(url: URL) {
    return (
      this.hostnames.includes(url.hostname.toLowerCase()) &&
      this.parsePath(url) !== undefined
    );
  }

  parseUrl(url: URL): ParsedSourceUrl {
    const parsed = this.parsePath(url);
    if (!parsed)
      throw new AppError(
        "UNSUPPORTED_URL",
        "Use a supported Shopify /products/[handle] or /collections/[handle] URL.",
        true,
      );
    return {
      ...parsed,
      normalizedUrl: normalizeSourceUrl(url.toString()),
      adapterId: this.id,
      hostname: url.hostname.toLowerCase(),
    };
  }

  async extractProduct(url: URL): Promise<NormalizedProduct> {
    const parsed = this.parseUrl(url);
    if (parsed.type !== "PRODUCT")
      throw new AppError("UNSUPPORTED_URL", "Expected a product URL.", true);
    const response = await safeFetch(`${parsed.normalizedUrl}.js`, {
      allowedHosts: new Set(this.hostnames),
      maxBytes: 2_000_000,
    });
    if (!response.ok)
      throw new AppError(
        "PRODUCT_NOT_FOUND",
        `Product JSON returned ${response.status}.`,
        true,
      );
    return normalizeLitlookzProductJson(
      await response.json(),
      parsed.normalizedUrl,
      {
        adapterId: this.id,
        hostname: parsed.hostname,
      },
    );
  }

  protected parsePath(url: URL) {
    const parts = url.pathname.replace(/\/+$/, "").split("/").filter(Boolean);
    const [resource, handle] = parts;
    if (
      (resource === "products" || resource === "collections") &&
      handle &&
      parts.length === 2
    ) {
      return {
        type:
          resource === "products"
            ? ("PRODUCT" as const)
            : ("COLLECTION" as const),
        handle,
      };
    }
    return undefined;
  }
}
