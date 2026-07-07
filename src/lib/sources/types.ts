import type { DiscoveredCollection } from "../litlookz/collection";
import type { NormalizedProduct, NormalizedSizeChart } from "../types";

export type ParsedSourceUrl =
  | {
      type: "PRODUCT";
      normalizedUrl: string;
      handle: string;
      adapterId: string;
      hostname: string;
    }
  | {
      type: "COLLECTION";
      normalizedUrl: string;
      handle: string;
      adapterId: string;
      hostname: string;
    };

export type ExtractedSizeChart = {
  chart?: NormalizedSizeChart;
  fingerprint?: string;
  localFilePath?: string;
};

export interface SourceAdapter {
  id: string;
  canHandle(url: URL): boolean;
  parseUrl(url: URL): ParsedSourceUrl;
  discoverCollection?(url: URL): Promise<DiscoveredCollection>;
  extractProduct(url: URL): Promise<NormalizedProduct>;
  extractSizeChart?(
    url: URL,
    product: NormalizedProduct,
  ): Promise<ExtractedSizeChart | undefined>;
}
