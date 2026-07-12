import crypto from "node:crypto";
import type { NormalizedSizeChart } from "../types";

export function cleanTable(headers: string[], rows: string[][]) {
  const cleanHeaders = headers.map(cleanCell);
  const cleanRows = rows
    .map((row) => row.map(cleanCell))
    .filter((row) => row.some(Boolean));
  const columnCount = Math.max(
    cleanHeaders.length,
    ...cleanRows.map((row) => row.length),
    0,
  );
  const keep = Array.from({ length: columnCount }, (_, index) => {
    return (
      Boolean(cleanHeaders[index]) ||
      cleanRows.some((row) => Boolean(row[index]))
    );
  });
  return {
    headers: cleanHeaders.filter((_, index) => keep[index]),
    rows: cleanRows.map((row) => row.filter((_, index) => keep[index])),
  };
}

export function normalizeTableFromMatrix(matrix: string[][]) {
  const cleaned = matrix
    .map((row) => row.map(cleanCell))
    .filter((row) => row.some(Boolean));
  const [headers = [], ...rows] = cleaned;
  return cleanTable(headers, rows);
}

export function inferUnit(text: string): "cm" | "in" | "mixed" | "unknown" {
  const lower = text.toLowerCase();
  const hasCm = /\bcm\b|centimeter/.test(lower);
  const hasIn = /\bin\b|inch|"/.test(lower);
  if (hasCm && hasIn) return "mixed";
  if (hasCm) return "cm";
  if (hasIn) return "in";
  return "unknown";
}

export function fingerprintSizeChart(
  chart: NormalizedSizeChart,
  bytes?: Buffer,
) {
  const hash = crypto.createHash("sha256");
  if (chart.type === "table") {
    hash.update(
      JSON.stringify({
        headers: chart.headers,
        rows: chart.rows,
        unit: chart.unit,
        notes: chart.notes,
      }),
    );
  } else if (bytes) {
    hash.update(bytes);
  } else {
    hash.update(JSON.stringify(chart));
  }
  return hash.digest("hex");
}

function cleanCell(value: string) {
  return value.replace(/\s+/g, " ").trim();
}
