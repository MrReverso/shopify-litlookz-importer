import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { cleanTable, fingerprintSizeChart } from "@/lib/size-chart/normalize";
import { normalizedProductSchema, type NormalizedSizeChart } from "@/lib/types";

describe("product normalization fixtures", () => {
  it("validates a multi-option product", () => {
    const fixture = JSON.parse(
      fs.readFileSync(
        path.join(__dirname, "fixtures/product-normalized.json"),
        "utf8",
      ),
    );
    const product = normalizedProductSchema.parse(fixture);
    expect(product.variants[0].optionValues).toEqual({
      Color: "Black",
      Size: "S",
    });
  });
});

describe("size chart normalization", () => {
  it("removes empty rows and columns", () => {
    expect(
      cleanTable(
        ["Size", "Bust", ""],
        [
          ["S", "32", ""],
          ["", "", ""],
        ],
      ),
    ).toEqual({
      headers: ["Size", "Bust"],
      rows: [["S", "32"]],
    });
  });

  it("fingerprints equivalent table data", () => {
    const chart: NormalizedSizeChart = {
      type: "table",
      title: "Size chart",
      unit: "in",
      headers: ["Size", "Bust"],
      rows: [["S", "32"]],
      notes: ["Measurements are approximate."],
      sourceUrl: "https://www.litlookzstudio.com/products/a",
    };
    expect(fingerprintSizeChart(chart)).toHaveLength(64);
    expect(fingerprintSizeChart(chart)).toBe(
      fingerprintSizeChart({ ...chart, title: "Other" }),
    );
  });
});
