import { AppError } from "./errors";
import { parseSourceUrlWithAdapter } from "./sources/registry";
import type { ParsedSourceUrl } from "./sources/types";

export type { ParsedSourceUrl };

export function normalizeSourceUrl(input: string): string {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new AppError(
      "UNSUPPORTED_URL",
      "Enter a valid product or collection URL.",
      true,
    );
  }

  if (url.protocol !== "https:") {
    throw new AppError(
      "UNSUPPORTED_URL",
      "Only HTTPS URLs are supported.",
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
  url.search = "";
  url.hash = "";
  url.pathname = url.pathname.replace(/\/+$/, "");
  return url.toString();
}

export function parseSourceUrl(input: string): ParsedSourceUrl {
  return parseSourceUrlWithAdapter(input);
}

export function productUrlFromHandle(handle: string): string {
  return `https://www.litlookzstudio.com/products/${handle}`;
}

export function sourceFingerprint(
  sourceAdapterId: string,
  normalizedSourceUrl: string,
  sourceProductId?: string,
) {
  return `${sourceAdapterId}:${normalizedSourceUrl}:${sourceProductId ?? ""}`;
}
