import { discoverLitlookzCollection } from "../litlookz/collection";
import { extractSizeChart } from "../size-chart/extract";
import { ShopifyStoreAdapter } from "./shopify-store-adapter";

export class LitlookzAdapter extends ShopifyStoreAdapter {
  constructor() {
    super("litlookz", ["litlookzstudio.com", "www.litlookzstudio.com"]);
  }

  async discoverCollection(url: URL) {
    const parsed = this.parseUrl(url);
    return discoverLitlookzCollection(parsed.handle);
  }

  async extractSizeChart(url: URL) {
    return extractSizeChart(url.toString());
  }
}
