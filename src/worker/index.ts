import { ImportItemStatus, SizeChartStatus } from "@prisma/client";
import { env } from "@/lib/env";
import { errorToMessage } from "@/lib/errors";
import { refreshJobCounts } from "@/lib/import-jobs";
import { prisma } from "@/lib/prisma";
import {
  importProductToShopify,
  type ShopifyImportStage,
} from "@/lib/shopify/import";
import { resolveSourceAdapter } from "@/lib/sources/registry";
import { closeSharedBrowser } from "@/lib/size-chart/browser-manager";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
let stopping = false;
type WorkerMode = "extract" | "import";

async function main() {
  console.log(
    JSON.stringify({
      level: "info",
      message: "worker_started",
      extractionConcurrency: env.EXTRACTION_CONCURRENCY,
      shopifyImportConcurrency: env.SHOPIFY_IMPORT_CONCURRENCY,
    }),
  );
  await recoverUnfinished();
  process.on("SIGINT", requestStop);
  process.on("SIGTERM", requestStop);
  await Promise.all(
    [
      ...Array.from({ length: env.EXTRACTION_CONCURRENCY }, (_, index) =>
        workerLoop(`extract-${index + 1}`, "extract"),
      ),
      ...Array.from({ length: env.SHOPIFY_IMPORT_CONCURRENCY }, (_, index) =>
        workerLoop(`import-${index + 1}`, "import"),
      ),
    ],
  );
  await closeSharedBrowser();
}

async function workerLoop(workerId: string, mode: WorkerMode) {
  while (!stopping) {
    const item = await claimNextItem(mode);
    if (!item) {
      await sleep(2500);
      continue;
    }
    console.log(
      JSON.stringify({
        level: "info",
        workerId,
        mode,
        message: "item_claimed",
        itemId: item.id,
        status: item.status,
      }),
    );
    await processItem(item.id);
  }
}

async function recoverUnfinished() {
  await prisma.importItem.updateMany({
    where: {
      status: { in: ["EXTRACTING", "EXTRACTING_SIZE_CHART"] },
    },
    data: { status: "QUEUED", lockedAt: null },
  });
  await prisma.importItem.updateMany({
    where: {
      status: {
        in: [
          "IMPORTING",
          "MEDIA_UPLOADING",
          "MEDIA_UPLOADED",
          "PRODUCT_CREATED",
          "SIZE_CHART_ATTACHED",
          "COLLECTION_ASSIGNED",
        ],
      },
    },
    data: { status: "READY_FOR_IMPORT", lockedAt: null },
  });
}

async function claimNextItem(mode: WorkerMode) {
  return prisma.$transaction(async (tx) => {
    const due = await tx.importItem.findFirst({
      where: {
        selected: true,
        status: mode === "extract" ? "QUEUED" : "READY_FOR_IMPORT",
        lockedAt: null,
        OR: [{ retryAfter: null }, { retryAfter: { lte: new Date() } }],
      },
      orderBy: { createdAt: "asc" },
    });
    if (!due) return null;
    const claimed = await tx.importItem.updateMany({
      where: { id: due.id, status: due.status, lockedAt: null },
      data: {
        status: mode === "import" ? "IMPORTING" : "EXTRACTING",
        lockedAt: new Date(),
      },
    });
    if (claimed.count !== 1) return null;
    return tx.importItem.findUnique({ where: { id: due.id } });
  });
}

async function processItem(itemId: string) {
  const item = await prisma.importItem.findUnique({
    where: { id: itemId },
    include: { importJob: true },
  });
  if (!item) return;
  try {
    if (item.status === ImportItemStatus.EXTRACTING) {
      const adapter = resolveSourceAdapter(item.normalizedSourceUrl);
      const product = await adapter.extractProduct(
        new URL(item.normalizedSourceUrl),
      );
      await prisma.importItem.update({
        where: { id: item.id },
        data: {
          status: "EXTRACTING_SIZE_CHART",
          extractionStatus: "PRODUCT_EXTRACTED",
          sourceProductId: product.sourceProductId,
          normalizedProductJson: product,
          errorCode: null,
          errorMessage: null,
        },
      });
      const size = adapter.extractSizeChart
        ? await adapter.extractSizeChart(
            new URL(item.normalizedSourceUrl),
            product,
          )
        : undefined;
      if (size?.chart && size.fingerprint) {
        product.sizeChart = size.chart;
        product.sizeChartFingerprint = size.fingerprint;
        await prisma.sizeChartAsset.upsert({
          where: { fingerprint: size.fingerprint },
          create: {
            fingerprint: size.fingerprint,
            type: size.chart.type,
            normalizedDataJson: size.chart,
            localFilePath: size.localFilePath,
          },
          update: {
            normalizedDataJson: size.chart,
            localFilePath: size.localFilePath,
          },
        });
      }
      await prisma.importItem.update({
        where: { id: item.id },
        data: {
          status: "READY_FOR_REVIEW",
          sizeChartStatus: size?.chart
            ? (size.chart.type.toUpperCase() as SizeChartStatus)
            : "NOT_FOUND",
          normalizedProductJson: product,
          editedProductJson: product,
          errorMessage: size?.chart
            ? null
            : "No size chart found. Product can still be imported.",
          lockedAt: null,
        },
      });
    } else if (item.status === ImportItemStatus.IMPORTING) {
      await prisma.importItem.update({
        where: { id: item.id },
        data: { status: "MEDIA_UPLOADING" },
      });
      const product = item.editedProductJson ?? item.normalizedProductJson;
      const shopifyProduct = await importProductToShopify(
        product,
        item.importJob.destinationCollectionTitle ?? undefined,
        async (status: ShopifyImportStage) => {
          await prisma.importItem.update({
            where: { id: item.id },
            data: { status },
          });
        },
      );
      await prisma.importItem.update({
        where: { id: item.id },
        data: {
          status: shopifyProduct.reused ? "SKIPPED" : "COMPLETED",
          importStatus: shopifyProduct.reused
            ? "REUSED_EXISTING_PRODUCT"
            : "COMPLETED",
          shopifyProductId: shopifyProduct.id,
          shopifyProductHandle: shopifyProduct.handle,
          errorMessage: shopifyProduct.warnings.length
            ? shopifyProduct.warnings.join("\n")
            : null,
          lockedAt: null,
        },
      });
    }
  } catch (error) {
    const message = errorToMessage(error);
    const retryCount = item.retryCount + 1;
    const permanent = isPermanent(message.code);
    const failedDuringImport = item.status === ImportItemStatus.IMPORTING;
    await prisma.importItem.update({
      where: { id: item.id },
      data: {
        status:
          permanent || retryCount >= 3
            ? "FAILED"
            : failedDuringImport
              ? "READY_FOR_IMPORT"
              : "QUEUED",
        importStatus: failedDuringImport ? "FAILED_DURING_IMPORT" : undefined,
        errorCode: message.code,
        errorMessage: message.message,
        retryCount,
        retryAfter: permanent
          ? null
          : new Date(Date.now() + Math.pow(2, retryCount) * 1000),
        lockedAt: null,
      },
    });
    console.log(
      JSON.stringify({
        level: "error",
        itemId: item.id,
        code: message.code,
        message: message.message,
        retryCount,
      }),
    );
  } finally {
    await refreshJobCounts(item.importJobId);
  }
}

function requestStop() {
  stopping = true;
}

function isPermanent(code: string) {
  return (
    code === "UNSUPPORTED_URL" ||
    code.endsWith("_INVALID") ||
    ["PRODUCT_NOT_FOUND", "COLLECTION_NOT_FOUND"].includes(code)
  );
}

main().catch((error) => {
  console.error(
    JSON.stringify({
      level: "fatal",
      message: error instanceof Error ? error.message : "worker failed",
    }),
  );
  process.exit(1);
});
