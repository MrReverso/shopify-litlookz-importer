import { ImportJobStatus, ImportSourceType } from "@prisma/client";
import { AppError } from "./errors";
import { prisma } from "./prisma";
import { parseSourceUrl } from "./source-url";
import { resolveSourceAdapter } from "./sources/registry";

export async function createImportJob(sourceUrl: string) {
  const parsed = parseSourceUrl(sourceUrl);
  const job = await prisma.importJob.create({
    data: {
      sourceUrl: parsed.normalizedUrl,
      sourceType:
        parsed.type === "PRODUCT"
          ? ImportSourceType.PRODUCT
          : ImportSourceType.COLLECTION,
      sourceCollectionHandle:
        parsed.type === "COLLECTION" ? parsed.handle : undefined,
      status:
        parsed.type === "PRODUCT"
          ? ImportJobStatus.DISCOVERED
          : ImportJobStatus.DISCOVERING,
    },
  });

  if (parsed.type === "PRODUCT") {
    await prisma.importItem.create({
      data: {
        importJobId: job.id,
        sourceUrl: parsed.normalizedUrl,
        normalizedSourceUrl: parsed.normalizedUrl,
        sourceHandle: parsed.handle,
      },
    });
    return prisma.importJob.update({
      where: { id: job.id },
      data: { totalItems: 1 },
    });
  }

  try {
    const adapter = resolveSourceAdapter(parsed.normalizedUrl);
    if (!adapter.discoverCollection)
      throw new AppError(
        "COLLECTION_DISCOVERY_FAILED",
        "This source does not support collection discovery.",
        true,
      );
    const collection = await adapter.discoverCollection(
      new URL(parsed.normalizedUrl),
    );
    if (collection.productUrls.length === 0)
      throw new AppError(
        "COLLECTION_DISCOVERY_FAILED",
        "No product URLs were found in the collection.",
        true,
      );
    await prisma.importItem.createMany({
      data: collection.productUrls.map((url) => {
        const product = parseSourceUrl(url);
        if (product.type !== "PRODUCT")
          throw new AppError(
            "COLLECTION_DISCOVERY_FAILED",
            "Collection contained a non-product URL.",
            true,
          );
        return {
          importJobId: job.id,
          sourceUrl: url,
          normalizedSourceUrl: product.normalizedUrl,
          sourceHandle: product.handle,
        };
      }),
    });
    return prisma.importJob.update({
      where: { id: job.id },
      data: {
        sourceCollectionTitle: collection.title,
        destinationCollectionTitle: collection.title,
        totalItems: collection.productUrls.length,
        status: ImportJobStatus.DISCOVERED,
      },
    });
  } catch (error) {
    await prisma.importJob.update({
      where: { id: job.id },
      data: { status: ImportJobStatus.FAILED },
    });
    throw error;
  }
}

export async function getImportJob(jobId: string) {
  return prisma.importJob.findUnique({
    where: { id: jobId },
    include: { items: { orderBy: { createdAt: "asc" } } },
  });
}

export async function refreshJobCounts(jobId: string) {
  const [completedItems, failedItems, skippedItems, totalItems, activeItems] =
    await Promise.all([
      prisma.importItem.count({
        where: { importJobId: jobId, status: "COMPLETED" },
      }),
      prisma.importItem.count({
        where: { importJobId: jobId, status: "FAILED" },
      }),
      prisma.importItem.count({
        where: { importJobId: jobId, status: "SKIPPED" },
      }),
      prisma.importItem.count({ where: { importJobId: jobId } }),
      prisma.importItem.count({
        where: {
          importJobId: jobId,
          status: { notIn: ["COMPLETED", "FAILED", "SKIPPED"] },
        },
      }),
    ]);
  return prisma.importJob.update({
    where: { id: jobId },
    data: {
      totalItems,
      completedItems,
      failedItems,
      skippedItems,
      status:
        activeItems === 0 && totalItems > 0
          ? ImportJobStatus.COMPLETED
          : undefined,
    },
  });
}
