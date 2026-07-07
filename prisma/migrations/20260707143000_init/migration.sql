CREATE TABLE "ImportJob" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "sourceUrl" TEXT NOT NULL,
  "sourceType" TEXT NOT NULL,
  "sourceCollectionHandle" TEXT,
  "sourceCollectionTitle" TEXT,
  "destinationCollectionTitle" TEXT,
  "status" TEXT NOT NULL DEFAULT 'QUEUED',
  "totalItems" INTEGER NOT NULL DEFAULT 0,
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
  "normalizedProductJson" JSONB,
  "editedProductJson" JSONB,
  "errorCode" TEXT,
  "errorMessage" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "ImportItem_importJobId_fkey" FOREIGN KEY ("importJobId") REFERENCES "ImportJob" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "ImportItem_importJobId_idx" ON "ImportItem"("importJobId");
CREATE INDEX "ImportItem_status_idx" ON "ImportItem"("status");
CREATE UNIQUE INDEX "ImportItem_importJobId_normalizedSourceUrl_key" ON "ImportItem"("importJobId", "normalizedSourceUrl");
