import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import * as cheerio from "cheerio";
import { AppError } from "../errors";
import { safeFetch } from "../security/fetch";
import type { NormalizedSizeChart } from "../types";
import { withSharedPage } from "./browser-manager";
import {
  fingerprintSizeChart,
  inferUnit,
  normalizeTableFromMatrix,
} from "./normalize";

export async function extractSizeChart(
  sourceUrl: string,
): Promise<{
  chart?: NormalizedSizeChart;
  fingerprint?: string;
  localFilePath?: string;
}> {
  const staticChart = await extractStaticSizeChart(sourceUrl);
  if (staticChart.chart) return staticChart;

  return withSharedPage(async (page) => {
    page.setDefaultTimeout(12000);
    await page.goto(sourceUrl, { waitUntil: "load", timeout: 20000 });
    await page.evaluate(() =>
      window.scrollBy(0, Math.floor(window.innerHeight * 0.8)),
    );
    await page.waitForTimeout(2500);

    const modalSelector =
      "dialog:visible, [role='dialog']:visible, .modal:visible, .drawer:visible, .popup:visible, .popover:visible";
    const beforeDialogs = await page.locator(modalSelector).count();
    const trigger = await findSizeChartTrigger(page);
    if (!trigger) return {};
    await trigger.click({ timeout: 8000 });
    await page.waitForTimeout(1000);

    const container = page.locator(modalSelector).nth(beforeDialogs);
    const root =
      (await container.count()) > 0 ? container : page.locator("body");
    const table = root.locator("table").first();
    if ((await table.count()) > 0) {
      const matrix = await table
        .locator("tr")
        .evaluateAll((trs) =>
          trs.map((tr) =>
            Array.from(tr.querySelectorAll("th,td")).map(
              (cell) => cell.textContent ?? "",
            ),
          ),
        );
      const cleaned = normalizeTableFromMatrix(matrix);
      const allText = await root.textContent();
      const excluded = new Set([
        ...(cleaned.headers ?? []),
        ...cleaned.rows.flat(),
        "×",
        "Close",
        "Size Chart",
      ]);
      const chart: NormalizedSizeChart = {
        type: "table",
        title:
          (await root
            .locator("h1,h2,h3,.title")
            .first()
            .textContent()
            .catch(() => undefined)) ?? undefined,
        unit: inferUnit(
          [
            ...(cleaned.headers ?? []),
            ...cleaned.rows.flat(),
            allText ?? "",
          ].join(" "),
        ),
        headers: cleaned.headers,
        rows: cleaned.rows,
        notes: (allText ?? "")
          .split("\n")
          .map((line) => line.trim())
          .filter((line) => line && !excluded.has(line))
          .slice(0, 5),
        sourceUrl,
      };
      return { chart, fingerprint: fingerprintSizeChart(chart) };
    }

    const image = root.locator("img").first();
    if ((await image.count()) > 0) {
      const srcset = await image.getAttribute("srcset");
      const src =
        highestQualitySrc(srcset) ??
        (await image.getAttribute("src")) ??
        (await image.getAttribute("data-src"));
      if (src) {
        const imageUrl = new URL(src, sourceUrl).toString();
        const { localFilePath, bytes } = await downloadChartImage(imageUrl);
        const chart: NormalizedSizeChart = {
          type: "image",
          imageUrl,
          localFilePath,
          altText: (await image.getAttribute("alt")) || "Size chart",
          sourceUrl,
        };
        return {
          chart,
          fingerprint: fingerprintSizeChart(chart, bytes),
          localFilePath,
        };
      }
    }

    if ((await container.count()) > 0) {
      const localFilePath = await screenshotPath(sourceUrl);
      await container.screenshot({ path: localFilePath });
      const bytes = await fs.readFile(localFilePath);
      const chart: NormalizedSizeChart = {
        type: "screenshot",
        localFilePath,
        altText: "Size chart",
        sourceUrl,
      };
      return {
        chart,
        fingerprint: fingerprintSizeChart(chart, bytes),
        localFilePath,
      };
    }
    throw new AppError(
      "SIZE_CHART_MODAL_EMPTY",
      "Size chart control opened but no usable chart was found.",
    );
  }).catch((error) => {
    if (error instanceof AppError) throw error;
    return {};
  });
}

async function extractStaticSizeChart(sourceUrl: string) {
  const response = await safeFetch(sourceUrl, { maxBytes: 2_000_000 });
  if (!response.ok) return {};
  const $ = cheerio.load(await response.text());
  const table = $("table")
    .filter((_, element) =>
      /size|bust|waist|length|shoulder/i.test($(element).text()),
    )
    .first();
  if (!table.length) return {};
  const matrix = table
    .find("tr")
    .toArray()
    .map((tr) =>
      $(tr)
        .find("th,td")
        .toArray()
        .map((cell) => $(cell).text()),
    );
  const cleaned = normalizeTableFromMatrix(matrix);
  if (cleaned.headers.length === 0 || cleaned.rows.length === 0) return {};
  const chart: NormalizedSizeChart = {
    type: "table",
    title: "Size chart",
    unit: inferUnit([...cleaned.headers, ...cleaned.rows.flat()].join(" ")),
    headers: cleaned.headers,
    rows: cleaned.rows,
    notes: [],
    sourceUrl,
  };
  return { chart, fingerprint: fingerprintSizeChart(chart) };
}

async function findSizeChartTrigger(page: import("playwright").Page) {
  const patterns = /size chart|size guide|sizing guide/i;
  const candidates = [
    page.getByRole("button", { name: patterns }).first(),
    page.getByRole("link", { name: patterns }).first(),
    page.locator("summary").filter({ hasText: patterns }).first(),
    page.locator("[aria-label]").filter({ hasText: patterns }).first(),
    page
      .locator(
        "[aria-label*='Size' i], [data-popup*='size' i], [data-modal*='size' i], [data-drawer*='size' i], .kiwi-sizing-modal-trigger, .ks-chart-modal-link, .ks-chart-container button, .kiwi-sizing-button",
      )
      .first(),
    page
      .locator("button, a, [role='button']")
      .filter({ hasText: patterns })
      .first(),
  ];
  for (const locator of candidates) {
    if ((await locator.count()) > 0) return locator;
  }
  return undefined;
}

function highestQualitySrc(srcset: string | null) {
  if (!srcset) return undefined;
  return srcset
    .split(",")
    .map((entry) => entry.trim().split(/\s+/)[0])
    .filter(Boolean)
    .at(-1);
}

async function downloadChartImage(imageUrl: string) {
  const response = await safeFetch(imageUrl, { maxBytes: 8_000_000 });
  if (!response.ok)
    throw new AppError(
      "IMAGE_DOWNLOAD_FAILED",
      `Image returned ${response.status}.`,
    );
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.startsWith("image/"))
    throw new AppError(
      "IMAGE_DOWNLOAD_FAILED",
      "Downloaded size chart is not an image.",
      true,
    );
  const bytes = Buffer.from(await response.arrayBuffer());
  const ext = contentType.includes("webp")
    ? "webp"
    : contentType.includes("png")
      ? "png"
      : "jpg";
  const dir = path.join(process.cwd(), "tmp", "size-charts");
  await fs.mkdir(dir, { recursive: true });
  const localFilePath = path.join(
    dir,
    `${crypto.createHash("sha256").update(bytes).digest("hex")}.${ext}`,
  );
  await fs.writeFile(localFilePath, bytes);
  return { localFilePath, bytes };
}

async function screenshotPath(sourceUrl: string) {
  const dir = path.join(process.cwd(), "tmp", "size-charts");
  await fs.mkdir(dir, { recursive: true });
  return path.join(
    dir,
    `${crypto.createHash("sha256").update(sourceUrl).digest("hex")}.png`,
  );
}
