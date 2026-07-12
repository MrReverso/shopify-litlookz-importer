import { describe, expect, it } from "vitest";
import {
  parseCollectionProductLinks,
  parseCollectionTitle,
} from "@/lib/litlookz/collection";

describe("collection parsing", () => {
  it("preserves title from structured or page content", () => {
    expect(
      parseCollectionTitle(
        `<script type="application/ld+json">{"name":"Summer Dresses"}</script>`,
      ),
    ).toBe("Summer Dresses");
    expect(
      parseCollectionTitle(`<title>Holiday Sets | Litlookz Studio</title>`),
    ).toBe("Holiday Sets");
  });

  it("dedupes product links while preserving order", () => {
    const parsed = parseCollectionProductLinks(`
      <a href="/products/one">One</a>
      <a href="https://www.litlookzstudio.com/products/two?utm=x">Two</a>
      <a href="/products/one">One duplicate</a>
      <a rel="next" href="/collections/all?page=2">Next</a>
    `);
    expect(parsed.productUrls).toEqual([
      "https://www.litlookzstudio.com/products/one",
      "https://www.litlookzstudio.com/products/two",
    ]);
    expect(parsed.hasNext).toBe(true);
  });
});
