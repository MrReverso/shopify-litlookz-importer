import { ImportItemStatus, SizeChartStatus } from "@prisma/client";
import { env } from "@/lib/env";
import { errorToMessage } from "@/lib/errors";
import { extractLitlookzProduct } from "@/lib/litlookz/product";
import { importProductToShopify } from "@/lib/shopify/import";
import { prisma } from "@/lib/prisma";
import { extractSizeChart } from "@/lib/size-chart/extract";
import { refreshJobCounts } from "@/lib/import-jobs";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  console.log(JSON.stringify({ level: "info", message: "worker_started", concurrency: env.IMPORT_CONCURRENCY }));
  await recoverUnfinished();
  while (true) {
    const item = await claimNextItem();
    if (!item) {
      await sleep(2500);
      continue;
    }
    await processItem(item.id);
  }
}

async function recoverUnfinished() {
  await prisma.importItem.updateMany({
    where: { status: { in: ["EXTRACTING", "EXTRACTING_SIZE_CHART", "IMPORTING", "MEDIA_UPLOADING"] } },
    data: { status: "QUEUED", lockedAt: null }
  });
}

async function claimNextItem() {
  const due = await prisma.importItem.findFirst({
    where: {
      selected: true,
      status: { in: ["QUEUED", "READY_FOR_IMPORT"] },
      OR: [{ retryAfter: null }, { retryAfter: { lte: new Date() } }]
    },
    orderBy: { createdAt: "asc" }
  });
  if (!due) return null;
  return prisma.importItem.update({
    where: { id: due.id },
    data: { status: due.status === "READY_FOR_IMPORT" ? "IMPORTING" : "EXTRACTING", lockedAt: new Date() }
  });
}

async function processItem(itemId: string) {
  const item = await prisma.importItem.findUnique({ where: { id: itemId }, include: { importJob: true } });
  if (!item) return;
  try {
    if (item.status === ImportItemStatus.EXTRACTING) {
      const product = await extractLitlookzProduct(item.sourceHandle);
      await prisma.importItem.update({
        where: { id: item.id },
        data: {
          status: "EXTRACTING_SIZE_CHART",
          extractionStatus: "PRODUCT_EXTRACTED",
          sourceProductId: product.sourceProductId,
          normalizedProductJson: product
        }
      });
      const size = await extractSizeChart(item.normalizedSourceUrl);
      if (size.chart && size.fingerprint) {
        product.sizeChart = size.chart;
        await prisma.sizeChartAsset.upsert({
          where: { fingerprint: size.fingerprint },
          create: { fingerprint: size.fingerprint, type: size.chart.type, normalizedDataJson: size.chart, localFilePath: size.localFilePath },
          update: {}
        });
      }
      await prisma.importItem.update({
        where: { id: item.id },
        data: {
          status: "READY_FOR_REVIEW",
          sizeChartStatus: size.chart ? (size.chart.type.toUpperCase() as SizeChartStatus) : "NOT_FOUND",
          normalizedProductJson: product,
          editedProductJson: product,
          lockedAt: null
        }
      });
    } else if (item.status === ImportItemStatus.IMPORTING) {
      const product = item.editedProductJson ?? item.normalizedProductJson;
      const shopifyProduct = await importProductToShopify(product, item.importJob.destinationCollectionTitle ?? undefined);
      await prisma.importItem.update({
        where: { id: item.id },
        data: { status: "COMPLETED", importStatus: "COMPLETED", shopifyProductId: shopifyProduct.id, shopifyProductHandle: shopifyProduct.handle, lockedAt: null }
      });
    }
  } catch (error) {
    const message = errorToMessage(error);
    const retryCount = item.retryCount + 1;
    const permanent = message.code === "DUPLICATE_PRODUCT" || message.code.endsWith("_INVALID") || message.code === "UNSUPPORTED_URL";
    await prisma.importItem.update({
      where: { id: item.id },
      data: {
        status: permanent || retryCount >= 3 ? (message.code === "DUPLICATE_PRODUCT" ? "SKIPPED" : "FAILED") : "QUEUED",
        errorCode: message.code,
        errorMessage: message.message,
        retryCount,
        retryAfter: permanent ? null : new Date(Date.now() + Math.pow(2, retryCount) * 1000),
        lockedAt: null
      }
    });
    console.log(JSON.stringify({ level: "error", itemId: item.id, ...message }));
  } finally {
    await refreshJobCounts(item.importJobId);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
