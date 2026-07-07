import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { AppError } from "../errors";

const privateRanges = [
  /^10\./,
  /^127\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^192\.168\./,
  /^0\./,
];

export async function assertPublicHttpsUrl(
  input: string,
  allowedHosts?: Set<string>,
) {
  const url = new URL(input);
  if (url.protocol !== "https:")
    throw new AppError(
      "UNSUPPORTED_URL",
      "Only HTTPS URLs may be fetched.",
      true,
    );
  if (allowedHosts && !allowedHosts.has(url.hostname.toLowerCase())) {
    throw new AppError("UNSUPPORTED_URL", "The URL host is not allowed.", true);
  }

  const records = await lookup(url.hostname, { all: true });
  for (const record of records) {
    if (
      isIP(record.address) === 4 &&
      privateRanges.some((range) => range.test(record.address))
    ) {
      throw new AppError(
        "UNSUPPORTED_URL",
        "Private network URLs are blocked.",
        true,
      );
    }
    if (
      record.address === "::1" ||
      record.address.startsWith("fc") ||
      record.address.startsWith("fd")
    ) {
      throw new AppError(
        "UNSUPPORTED_URL",
        "Private network URLs are blocked.",
        true,
      );
    }
  }
}

export async function safeFetch(
  input: string,
  init?: RequestInit & { maxBytes?: number; allowedHosts?: Set<string> },
) {
  await assertPublicHttpsUrl(input, init?.allowedHosts);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(input, { ...init, signal: controller.signal });
    const maxBytes = init?.maxBytes ?? 5_000_000;
    const length = Number(response.headers.get("content-length") ?? "0");
    if (length > maxBytes)
      throw new AppError(
        "IMAGE_DOWNLOAD_FAILED",
        "Downloaded file is too large.",
        true,
      );
    return response;
  } finally {
    clearTimeout(timeout);
  }
}
