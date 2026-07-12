import { describe, expect, it } from "vitest";
import { parseSourceUrl } from "@/lib/source-url";
import { resolveSourceAdapter } from "@/lib/sources/registry";

describe("source adapter registry", () => {
  it("resolves Litlookz as a Shopify store source adapter", () => {
    const parsed = parseSourceUrl(
      "https://www.litlookzstudio.com/products/sample?utm=x#reviews",
    );
    expect(parsed).toMatchObject({
      type: "PRODUCT",
      handle: "sample",
      adapterId: "litlookz",
      hostname: "www.litlookzstudio.com",
      normalizedUrl: "https://www.litlookzstudio.com/products/sample",
    });
    expect(resolveSourceAdapter(parsed.normalizedUrl).id).toBe("litlookz");
  });

  it("rejects unsupported stores", () => {
    expect(() => parseSourceUrl("https://example.com/products/sample")).toThrow(
      /No source adapter/,
    );
  });
});
