import * as cheerio from "cheerio";
import { AppError } from "../errors";
import { normalizeSourceUrl, productUrlFromHandle } from "../source-url";
import { safeFetch } from "../security/fetch";

const allowedHosts = new Set(["litlookzstudio.com", "www.litlookzstudio.com"]);

export type DiscoveredCollection = {
  title?: string;
  productUrls: string[];
};

type ShopifyProductsJson = {
  products?: Array<{ handle: string }>;
};

export async function discoverLitlookzCollection(handle: string): Promise<DiscoveredCollection> {
  const fromJson = await discoverFromJson(handle);
  if (fromJson.productUrls.length > 0) return fromJson;
  return discoverFromHtml(handle);
}

async function discoverFromJson(handle: string): Promise<DiscoveredCollection> {
  const urls: string[] = [];
  let page = 1;
  while (page <= 100) {
    const url = `https://www.litlookzstudio.com/collections/${handle}/products.json?limit=250&page=${page}`;
    const response = await safeFetch(url, { allowedHosts, maxBytes: 5_000_000 });
    if (!response.ok) break;
    const data = (await response.json()) as ShopifyProductsJson;
    const products = data.products ?? [];
    if (products.length === 0) break;
    urls.push(...products.map((product) => productUrlFromHandle(product.handle)));
    if (products.length < 250) break;
    page += 1;
  }
  return { productUrls: dedupe(urls) };
}

async function discoverFromHtml(handle: string): Promise<DiscoveredCollection> {
  const discovered: string[] = [];
  let title: string | undefined;
  let page = 1;
  while (page <= 100) {
    const url = `https://www.litlookzstudio.com/collections/${handle}${page === 1 ? "" : `?page=${page}`}`;
    const response = await safeFetch(url, { allowedHosts, maxBytes: 5_000_000 });
    if (!response.ok) {
      if (page === 1) throw new AppError("COLLECTION_NOT_FOUND", `Collection returned ${response.status}.`, true);
      break;
    }
    const $ = cheerio.load(await response.text());
    title ??= $("h1").first().text().trim() || undefined;
    const before = discovered.length;
    $("a[href*='/products/']").each((_, element) => {
      const href = $(element).attr("href");
      if (!href) return;
      const absolute = new URL(href, "https://www.litlookzstudio.com").toString();
      try {
        discovered.push(normalizeSourceUrl(absolute));
      } catch {}
    });
    const hasNext = $("a[rel='next'], a[href*='page=']").toArray().some((element) => {
      const href = $(element).attr("href") ?? "";
      return href.includes(`page=${page + 1}`);
    });
    if (!hasNext && discovered.length === before) break;
    if (!hasNext) break;
    page += 1;
  }
  return { title, productUrls: dedupe(discovered) };
}

function dedupe(urls: string[]) {
  return [...new Map(urls.map((url) => [url, url])).values()];
}
