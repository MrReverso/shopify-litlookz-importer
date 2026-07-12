import { describe, expect, it } from "vitest";
import {
  addMoney,
  centsToDecimal,
  decimalToCents,
  multiplyMoney,
  roundTo99,
} from "@/lib/money";
import {
  normalizeSourceUrl,
  parseSourceUrl,
  sourceFingerprint,
} from "@/lib/source-url";

describe("source URL parsing", () => {
  it("normalizes product URLs", () => {
    expect(
      normalizeSourceUrl(
        "https://WWW.litlookzstudio.com/products/example-product/?utm_source=x#reviews",
      ),
    ).toBe("https://www.litlookzstudio.com/products/example-product");
  });

  it("detects product and collection URLs", () => {
    expect(
      parseSourceUrl("https://www.litlookzstudio.com/products/a").type,
    ).toBe("PRODUCT");
    expect(
      parseSourceUrl("https://litlookzstudio.com/collections/b").type,
    ).toBe("COLLECTION");
  });

  it("rejects unsupported hostnames", () => {
    expect(() => parseSourceUrl("https://example.com/products/a")).toThrow(
      /No source adapter/,
    );
  });

  it("rejects unsafe URL forms", () => {
    expect(() =>
      parseSourceUrl("http://www.litlookzstudio.com/products/a"),
    ).toThrow(/HTTPS/);
    expect(() =>
      parseSourceUrl("https://user:pass@www.litlookzstudio.com/products/a"),
    ).toThrow(/Credentials/);
    expect(() =>
      parseSourceUrl("https://www.litlookzstudio.com:444/products/a"),
    ).toThrow(/ports/);
  });
});

describe("money helpers", () => {
  it("uses integer cents", () => {
    expect(decimalToCents("10.05")).toBe(1005);
    expect(centsToDecimal(1005)).toBe("10.05");
  });

  it("applies edits", () => {
    expect(multiplyMoney("10.00", 2.5)).toBe("25.00");
    expect(addMoney("10.00", "2.35")).toBe("12.35");
    expect(roundTo99("24.50")).toBe("24.99");
    expect(roundTo99("24.99")).toBe("24.99");
    expect(roundTo99("25.01")).toBe("25.99");
  });

  it("creates duplicate fingerprints", () => {
    expect(sourceFingerprint("litlookz", "https://x/products/a", "1")).toBe(
      "litlookz:https://x/products/a:1",
    );
  });
});
