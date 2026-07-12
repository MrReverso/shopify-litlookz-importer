import { describe, expect, it } from "vitest";
import {
  normalizeTableFromMatrix,
  fingerprintSizeChart,
} from "@/lib/size-chart/normalize";
import type { NormalizedSizeChart } from "@/lib/types";

describe("workflow pure logic", () => {
  it("normalizes table rows without duplicating headers", () => {
    expect(
      normalizeTableFromMatrix([
        ["Size", "Bust", ""],
        ["S", "32", ""],
        ["", "", ""],
      ]),
    ).toEqual({
      headers: ["Size", "Bust"],
      rows: [["S", "32"]],
    });
  });

  it("fingerprints image bytes for chart dedupe", () => {
    const chart: NormalizedSizeChart = {
      type: "image",
      imageUrl: "https://example.com/chart.png",
      altText: "Chart",
      sourceUrl: "https://www.litlookzstudio.com/products/a",
    };
    expect(fingerprintSizeChart(chart, Buffer.from("image"))).toBe(
      fingerprintSizeChart(chart, Buffer.from("image")),
    );
  });

  it("uses identical chart fingerprints for dedupe across products", () => {
    const first = fingerprintSizeChart(
      {
        type: "screenshot",
        localFilePath: "/tmp/a.png",
        altText: "Chart",
        sourceUrl: "https://www.litlookzstudio.com/products/a",
      },
      Buffer.from("same-chart"),
    );
    const second = fingerprintSizeChart(
      {
        type: "screenshot",
        localFilePath: "/tmp/b.png",
        altText: "Chart",
        sourceUrl: "https://www.litlookzstudio.com/products/b",
      },
      Buffer.from("same-chart"),
    );
    expect(first).toBe(second);
  });
});
