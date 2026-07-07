import { ImportJobStatus, ImportSourceType } from "@prisma/client";
import { AppError } from "./errors";
import { extractLitlookzProduct } from "./litlookz/product";
import { prisma } from "./prisma";
import { parseSourceUrl } from "./source-url";

export async function createImportJob(sourceUrl: string) {
  const parsed = parseSourceUrl(sourceUrl);

  if (parsed.type === "COLLECTION") {
    throw new AppError(
      "COLLECTION_IMPORT_NOT_READY",
      "Collection URLs are detected, but collection import starts in Phase 3.",
      true,
    );
  }

  const job = await prisma.importJob.create({
    data: {
      sourceUrl: parsed.normalizedUrl,
      sourceType: ImportSourceType.PRODUCT,
      status: ImportJobStatus.QUEUED,
    },
  });

  const item = await prisma.importItem.create({
    data: {
      importJobId: job.id,
      sourceUrl: parsed.normalizedUrl,
      normalizedSourceUrl: parsed.normalizedUrl,
      sourceHandle: parsed.handle,
      status: "EXTRACTING",
    },
  });

  try {
    const product = await extractLitlookzProduct(parsed.handle);
    await prisma.importItem.update({
      where: { id: item.id },
      data: {
        sourceProductId: product.sourceProductId,
        status: "READY_FOR_REVIEW",
        extractionStatus: "PRODUCT_EXTRACTED",
        normalizedProductJson: product,
        editedProductJson: product,
      },
    });

    return prisma.importJob.update({
      where: { id: job.id },
      data: { totalItems: 1, status: ImportJobStatus.READY_FOR_REVIEW },
    });
  } catch (error) {
    await prisma.importItem.update({
      where: { id: item.id },
      data: {
        status: "FAILED",
        extractionStatus: "FAILED",
        ...errorFields(error),
      },
    });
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

function errorFields(error: unknown) {
  if (error instanceof AppError)
    return { errorCode: error.code, errorMessage: error.message };
  if (error instanceof Error)
    return { errorCode: "PRODUCT_EXTRACT_FAILED", errorMessage: error.message };
  return {
    errorCode: "PRODUCT_EXTRACT_FAILED",
    errorMessage: "Product extraction failed.",
  };
}
