import { chromium, type Browser, type Page } from "playwright";
import { env } from "../env";

const maxPages = Math.max(1, Number(process.env.PLAYWRIGHT_MAX_PAGES ?? "2"));
let browser: Browser | undefined;
let activePages = 0;
const waiters: Array<() => void> = [];

export async function withSharedPage<T>(
  fn: (page: Page) => Promise<T>,
): Promise<T> {
  await acquireSlot();
  const page = await getBrowser().then((activeBrowser) =>
    activeBrowser.newPage(),
  );
  try {
    return await fn(page);
  } finally {
    await page.close().catch(() => undefined);
    releaseSlot();
  }
}

export async function closeSharedBrowser() {
  await browser?.close().catch(() => undefined);
  browser = undefined;
}

async function getBrowser() {
  if (!browser || !browser.isConnected()) {
    browser = await chromium.launch({ headless: env.PLAYWRIGHT_HEADLESS });
    browser.on("disconnected", () => {
      browser = undefined;
    });
  }
  return browser;
}

async function acquireSlot() {
  if (activePages < maxPages) {
    activePages += 1;
    return;
  }
  await new Promise<void>((resolve) => waiters.push(resolve));
  activePages += 1;
}

function releaseSlot() {
  activePages = Math.max(0, activePages - 1);
  waiters.shift()?.();
}
