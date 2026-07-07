CREATE TABLE "ImportJob" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "sourceUrl" TEXT NOT NULL,
  "sourceType" TEXT NOT NULL,
  "sourceCollectionHandle" TEXT,
  "sourceCollectionTitle" TEXT,
  "destinationCollectionTitle" TEXT,
  "status" TEXT NOT NULL DEFAULT 'QUEUED',
  "totalItems" INTEGER NOT NULL DEFAULT 0,
  "completedItems" INTEGER NOT NULL DEFAULT 0,
  "failedItems" INTEGER NOT NULL DEFAULT 0,
  "skippedItems" INTEGER NOT NULL DEFAULT 0,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL
);

CREATE TABLE "ImportItem" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "importJobId" TEXT NOT NULL,
  "sourceUrl" TEXT NOT NULL,
  "normalizedSourceUrl" TEXT NOT NULL,
  "sourceHandle" TEXT NOT NULL,
  "sourceProductId" TEXT,
  "selected" BOOLEAN NOT NULL DEFAULT true,
  "status" TEXT NOT NULL DEFAULT 'QUEUED',
  "extractionStatus" TEXT,
  "sizeChartStatus" TEXT NOT NULL DEFAULT 'PENDING',
  "importStatus" TEXT,
  "normalizedProductJson" JSONB,
  "editedProductJson" JSONB,
  "shopifyProductId" TEXT,
  "shopifyProductHandle" TEXT,
  "errorCode" TEXT,
  "errorMessage" TEXT,
  "retryCount" INTEGER NOT NULL DEFAULT 0,
  "retryAfter" DATETIME,
  "lockedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "ImportItem_importJobId_fkey" FOREIGN KEY ("importJobId") REFERENCES "ImportJob" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "SizeChartAsset" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "fingerprint" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "normalizedDataJson" JSONB,
  "localFilePath" TEXT,
  "shopifyFileId" TEXT,
  "shopifyCdnUrl" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "ImportedProduct" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "sourceUrl" TEXT NOT NULL,
  "sourceProductId" TEXT,
  "sourceFingerprint" TEXT NOT NULL,
  "shopifyProductId" TEXT NOT NULL,
  "shopifyProductHandle" TEXT NOT NULL,
  "lastImportedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "ImportItem_importJobId_idx" ON "ImportItem"("importJobId");
CREATE INDEX "ImportItem_status_retryAfter_idx" ON "ImportItem"("status", "retryAfter");
CREATE UNIQUE INDEX "ImportItem_importJobId_normalizedSourceUrl_key" ON "ImportItem"("importJobId", "normalizedSourceUrl");
CREATE UNIQUE INDEX "SizeChartAsset_fingerprint_key" ON "SizeChartAsset"("fingerprint");
CREATE UNIQUE INDEX "ImportedProduct_sourceFingerprint_key" ON "ImportedProduct"("sourceFingerprint");
