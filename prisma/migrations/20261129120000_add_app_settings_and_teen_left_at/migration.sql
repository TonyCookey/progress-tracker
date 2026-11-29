-- S19: additive only. New nullable column + new table + in-migration backfill.

-- AlterTable
ALTER TABLE "Teen" ADD COLUMN "leftAt" TIMESTAMP(3);

-- Backfill: teens already LEFT get their last-updated time as the best available leave date.
UPDATE "Teen" SET "leftAt" = "updatedAt" WHERE "status" = 'LEFT' AND "leftAt" IS NULL;

-- CreateTable
CREATE TABLE "AppSettings" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL DEFAULT 'default',
    "crossBaseReads" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppSettings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AppSettings_key_key" ON "AppSettings"("key");
