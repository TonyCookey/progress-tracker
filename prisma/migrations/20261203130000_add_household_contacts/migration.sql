-- Additive: several contacts per household.
CREATE TABLE "HouseholdContact" (
    "id" TEXT NOT NULL,
    "householdId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "relationship" TEXT,
    "phone" TEXT,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HouseholdContact_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "HouseholdContact_householdId_idx" ON "HouseholdContact"("householdId");

ALTER TABLE "HouseholdContact" ADD CONSTRAINT "HouseholdContact_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill: each household's existing contact becomes its primary contact. The old columns are kept.
INSERT INTO "HouseholdContact" ("id", "householdId", "name", "phone", "isPrimary", "sortOrder", "updatedAt")
SELECT 'hc_' || "id", "id",
       COALESCE(NULLIF(TRIM("primaryContactName"), ''), 'Primary contact'),
       NULLIF(TRIM("primaryContactPhone"), ''),
       true, 0, CURRENT_TIMESTAMP
FROM "Household"
WHERE COALESCE(NULLIF(TRIM("primaryContactName"), ''), NULLIF(TRIM("primaryContactPhone"), '')) IS NOT NULL;
