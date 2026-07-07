import { AppError } from "./errors";

const allowedHosts = new Set(["litlookzstudio.com", "www.litlookzstudio.com"]);

export type ParsedSourceUrl =
  | { type: "PRODUCT"; normalizedUrl: string; handle: string }
  | { type: "COLLECTION"; normalizedUrl: string; handle: string };

export function normalizeSourceUrl(input: string): string {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new AppError(
      "UNSUPPORTED_URL",
      "Enter a valid Litlookz Studio product or collection URL.",
      true,
    );
  }

  if (url.protocol !== "https:") {
    throw new AppError(
      "UNSUPPORTED_URL",
      "Only HTTPS Litlookz Studio URLs are supported.",
      true,
    );
  }
  if (url.username || url.password || url.port) {
    throw new AppError(
      "UNSUPPORTED_URL",
      "Credentials and custom ports are not supported in source URLs.",
      true,
    );
  }

  url.hostname = url.hostname.toLowerCase();
  if (!allowedHosts.has(url.hostname)) {
    throw new AppError(
      "UNSUPPORTED_URL",
      "Only litlookzstudio.com URLs are supported in this version.",
      true,
    );
  }

  url.search = "";
  url.hash = "";
  url.pathname = url.pathname.replace(/\/+$/, "");
  return url.toString();
}

export function parseSourceUrl(input: string): ParsedSourceUrl {
  const normalizedUrl = normalizeSourceUrl(input);
  const url = new URL(normalizedUrl);
  const parts = url.pathname.split("/").filter(Boolean);
  const [resource, handle] = parts;

  if (
    (resource === "products" || resource === "collections") &&
    handle &&
    parts.length === 2
  ) {
    return {
      type: resource === "products" ? "PRODUCT" : "COLLECTION",
      normalizedUrl,
      handle,
    };
  }

  throw new AppError(
    "UNSUPPORTED_URL",
    "Use a Litlookz Studio /products/[handle] or /collections/[handle] URL.",
    true,
  );
}

export function productUrlFromHandle(handle: string): string {
  return `https://www.litlookzstudio.com/products/${handle}`;
}

export function sourceFingerprint(
  sourcePlatform: string,
  normalizedSourceUrl: string,
  sourceProductId?: string,
) {
  return `${sourcePlatform}:${normalizedSourceUrl}:${sourceProductId ?? ""}`;
}
