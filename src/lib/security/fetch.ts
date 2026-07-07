import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { AppError } from "../errors";

const privateV4 = [
  /^0\./,
  /^10\./,
  /^127\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^192\.168\./,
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
  if (url.username || url.password)
    throw new AppError("UNSUPPORTED_URL", "URL credentials are blocked.", true);
  if (allowedHosts && !allowedHosts.has(url.hostname.toLowerCase())) {
    throw new AppError("UNSUPPORTED_URL", "The URL host is not allowed.", true);
  }

  const records = await lookup(url.hostname, { all: true });
  for (const record of records) {
    if (isPrivateAddress(record.address)) {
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
  init?: RequestInit & {
    maxBytes?: number;
    allowedHosts?: Set<string>;
    timeoutMs?: number;
    redirects?: number;
  },
) {
  const redirects = init?.redirects ?? 0;
  if (redirects > 5)
    throw new AppError("UNSUPPORTED_URL", "Too many redirects.", true);
  await assertPublicHttpsUrl(input, init?.allowedHosts);

  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    init?.timeoutMs ?? 20_000,
  );
  try {
    const response = await fetch(input, {
      ...init,
      redirect: "manual",
      signal: controller.signal,
    });
    if (isRedirect(response.status)) {
      const location = response.headers.get("location");
      if (!location)
        throw new AppError(
          "UNSUPPORTED_URL",
          "Redirect without location is blocked.",
          true,
        );
      return safeFetch(new URL(location, input).toString(), {
        ...init,
        redirects: redirects + 1,
      });
    }

    const maxBytes = init?.maxBytes ?? 5_000_000;
    const length = Number(response.headers.get("content-length") ?? "0");
    if (length > maxBytes)
      throw new AppError(
        "DOWNLOAD_TOO_LARGE",
        "Downloaded file is too large.",
        true,
      );
    if (!response.body) return response;

    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new AppError(
          "DOWNLOAD_TOO_LARGE",
          "Downloaded file is too large.",
          true,
        );
      }
      chunks.push(value);
    }
    return new Response(Buffer.concat(chunks), {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
  } finally {
    clearTimeout(timeout);
  }
}

function isRedirect(status: number) {
  return [301, 302, 303, 307, 308].includes(status);
}

function isPrivateAddress(address: string) {
  if (isIP(address) === 4)
    return privateV4.some((range) => range.test(address));
  const lower = address.toLowerCase();
  return (
    lower === "::1" ||
    lower.startsWith("fc") ||
    lower.startsWith("fd") ||
    lower.startsWith("fe80") ||
    lower === "::"
  );
}
