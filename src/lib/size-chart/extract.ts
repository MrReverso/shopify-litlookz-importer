import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";
import { env } from "../env";
import { AppError } from "../errors";
import { safeFetch } from "../security/fetch";
import type { NormalizedSizeChart } from "../types";
import { cleanTable, fingerprintSizeChart, inferUnit } from "./normalize";

export async function extractSizeChart(sourceUrl: string): Promise<{ chart?: NormalizedSizeChart; fingerprint?: string; localFilePath?: string }> {
  const browser = await chromium.launch({ headless: env.PLAYWRIGHT_HEADLESS });
  const page = await browser.newPage();
  page.setDefaultTimeout(12000);
  try {
    await page.goto(sourceUrl, { waitUntil: "domcontentloaded", timeout: 20000 });
    const trigger = page
      .locator("button, a, summary, [role='button'], [aria-label]")
      .filter({ hasText: /size chart|size guide|sizing guide/i })
      .first();
    if ((await trigger.count()) === 0) return {};
    await trigger.click({ timeout: 8000 });
    await page.waitForTimeout(750);
    const container = page
      .locator("dialog:visible, [role='dialog']:visible, .modal:visible, .drawer:visible, .popup:visible, .popover:visible")
      .first();
    const root = (await container.count()) > 0 ? container : page.locator("body");
    const table = root.locator("table").first();
    if ((await table.count()) > 0) {
      const headers = await table.locator("thead th, tr:first-child th, tr:first-child td").allTextContents();
      const rows = await table.locator("tbody tr, tr").evaluateAll((trs) =>
        trs.slice(1).map((tr) => Array.from(tr.querySelectorAll("th,td")).map((cell) => cell.textContent ?? ""))
      );
      const cleaned = cleanTable(headers, rows);
      const allText = await root.textContent();
      const chart: NormalizedSizeChart = {
        type: "table",
        title: await root.locator("h1,h2,h3,.title").first().textContent().catch(() => undefined) ?? undefined,
        unit: inferUnit([...(cleaned.headers ?? []), ...cleaned.rows.flat(), allText ?? ""].join(" ")),
        headers: cleaned.headers,
        rows: cleaned.rows,
        notes: (allText ?? "").split("\n").map((line) => line.trim()).filter((line) => line && !cleaned.rows.flat().includes(line)).slice(0, 5),
        sourceUrl
      };
      return { chart, fingerprint: fingerprintSizeChart(chart) };
    }
    const image = root.locator("img").first();
    if ((await image.count()) > 0) {
      const src = await image.getAttribute("src");
      if (src) {
        const imageUrl = new URL(src, sourceUrl).toString();
        const { localFilePath, bytes } = await downloadChartImage(imageUrl);
        const chart: NormalizedSizeChart = {
          type: "image",
          imageUrl,
          localFilePath,
          altText: (await image.getAttribute("alt")) || "Size chart",
          sourceUrl
        };
        return { chart, fingerprint: fingerprintSizeChart(chart, bytes), localFilePath };
      }
    }
    if ((await container.count()) > 0) {
      const localFilePath = await screenshotPath(sourceUrl);
      await container.screenshot({ path: localFilePath });
      const bytes = await fs.readFile(localFilePath);
      const chart: NormalizedSizeChart = { type: "screenshot", localFilePath, altText: "Size chart", sourceUrl };
      return { chart, fingerprint: fingerprintSizeChart(chart, bytes), localFilePath };
    }
    throw new AppError("SIZE_CHART_MODAL_EMPTY", "Size chart control opened but no usable chart was found.");
  } catch (error) {
    if (error instanceof AppError) throw error;
    return {};
  } finally {
    await browser.close();
  }
}

async function downloadChartImage(imageUrl: string) {
  const response = await safeFetch(imageUrl, { maxBytes: 8_000_000 });
  if (!response.ok) throw new AppError("IMAGE_DOWNLOAD_FAILED", `Image returned ${response.status}.`);
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.startsWith("image/")) throw new AppError("IMAGE_DOWNLOAD_FAILED", "Downloaded size chart is not an image.", true);
  const bytes = Buffer.from(await response.arrayBuffer());
  const ext = contentType.includes("png") ? "png" : "jpg";
  const dir = path.join(process.cwd(), "tmp", "size-charts");
  await fs.mkdir(dir, { recursive: true });
  const localFilePath = path.join(dir, `${crypto.createHash("sha256").update(bytes).digest("hex")}.${ext}`);
  await fs.writeFile(localFilePath, bytes);
  return { localFilePath, bytes };
}

async function screenshotPath(sourceUrl: string) {
  const dir = path.join(process.cwd(), "tmp", "size-charts");
  await fs.mkdir(dir, { recursive: true });
  return path.join(dir, `${crypto.createHash("sha256").update(sourceUrl).digest("hex")}.png`);
}
