import * as cheerio from "cheerio";
import { AppError } from "../errors";
import { normalizeSourceUrl, productUrlFromHandle } from "../source-url";
import { safeFetch } from "../security/fetch";

const allowedHosts = new Set(["litlookzstudio.com", "www.litlookzstudio.com"]);

export type DiscoveredCollection = {
  handle: string;
  title: string;
  productUrls: string[];
};

type ShopifyProductsJson = {
  products?: Array<{ handle: string }>;
};

export async function discoverLitlookzCollection(
  handle: string,
): Promise<DiscoveredCollection> {
  const [title, fromJson] = await Promise.all([
    discoverCollectionTitle(handle),
    discoverFromJson(handle),
  ]);
  const productUrls =
    fromJson.length > 0
      ? fromJson
      : await discoverFromHtmlPages(handle).then(
          (result) => result.productUrls,
        );
  if (productUrls.length === 0)
    throw new AppError(
      "COLLECTION_DISCOVERY_FAILED",
      "No product URLs were found in the collection.",
      true,
    );
  return { handle, title, productUrls };
}

export async function discoverCollectionTitle(handle: string): Promise<string> {
  const url = `https://www.litlookzstudio.com/collections/${handle}`;
  const response = await safeFetch(url, { allowedHosts, maxBytes: 2_000_000 });
  if (!response.ok) return titleFromHandle(handle);
  const html = await response.text();
  return parseCollectionTitle(html) ?? titleFromHandle(handle);
}

export function parseCollectionTitle(html: string): string | undefined {
  const $ = cheerio.load(html);
  const jsonLdTitle = $("script[type='application/ld+json']")
    .toArray()
    .map((element) => {
      try {
        const parsed = JSON.parse($(element).text()) as {
          name?: string;
          headline?: string;
          "@type"?: string;
        };
        return parsed.name ?? parsed.headline;
      } catch {
        return undefined;
      }
    })
    .find(Boolean);
  return cleanTitle(
    firstPresent(
      jsonLdTitle,
      $("meta[property='og:title']").attr("content"),
      $("h1").first().text(),
      $("title").text(),
    ),
  );
}

export function parseCollectionProductLinks(html: string) {
  const $ = cheerio.load(html);
  const urls: string[] = [];
  $("a[href*='/products/']").each((_, element) => {
    const href = $(element).attr("href");
    if (!href) return;
    try {
      urls.push(
        normalizeSourceUrl(
          new URL(href, "https://www.litlookzstudio.com").toString(),
        ),
      );
    } catch {}
  });
  const hasNext = $("a[rel='next'], a[href*='page=']")
    .toArray()
    .some((element) => /\bpage=\d+/.test($(element).attr("href") ?? ""));
  return { productUrls: dedupe(urls), hasNext };
}

async function discoverFromJson(handle: string): Promise<string[]> {
  const urls: string[] = [];
  for (let page = 1; page <= 100; page += 1) {
    const url = `https://www.litlookzstudio.com/collections/${handle}/products.json?limit=250&page=${page}`;
    const response = await safeFetch(url, {
      allowedHosts,
      maxBytes: 5_000_000,
    });
    if (!response.ok) break;
    const data = (await response.json()) as ShopifyProductsJson;
    const products = data.products ?? [];
    if (products.length === 0) break;
    urls.push(
      ...products.map((product) => productUrlFromHandle(product.handle)),
    );
    if (products.length < 250) break;
  }
  return dedupe(urls);
}

async function discoverFromHtmlPages(
  handle: string,
): Promise<{ title?: string; productUrls: string[] }> {
  const urls: string[] = [];
  let title: string | undefined;
  for (let page = 1; page <= 100; page += 1) {
    const url = `https://www.litlookzstudio.com/collections/${handle}${page === 1 ? "" : `?page=${page}`}`;
    const response = await safeFetch(url, {
      allowedHosts,
      maxBytes: 5_000_000,
    });
    if (!response.ok) {
      if (page === 1)
        throw new AppError(
          "COLLECTION_NOT_FOUND",
          `Collection returned ${response.status}.`,
          true,
        );
      break;
    }
    const html = await response.text();
    title ??= parseCollectionTitle(html);
    const parsed = parseCollectionProductLinks(html);
    urls.push(...parsed.productUrls);
    if (!parsed.hasNext) break;
  }
  return { title, productUrls: dedupe(urls) };
}

function dedupe(urls: string[]) {
  return [...new Map(urls.map((url) => [url, url])).values()];
}

function cleanTitle(value?: string) {
  return (
    value
      ?.replace(/\s+/g, " ")
      .replace(/\s*[|-]\s*Litlookz Studio\s*$/i, "")
      .trim() || undefined
  );
}

function firstPresent(...values: Array<string | undefined>) {
  return values.map((value) => value?.trim()).find(Boolean);
}

function titleFromHandle(handle: string) {
  return handle
    .split("-")
    .filter(Boolean)
    .map((part) => part[0]?.toUpperCase() + part.slice(1))
    .join(" ");
}
