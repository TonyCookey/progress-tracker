-- S17: link offerings to activities. Additive only: one nullable column, an index, a
-- foreign key (ON DELETE SET NULL - activities are soft-deleted anyway), and a
-- conservative backfill. No existing column is dropped, renamed or made NOT NULL;
-- `service`, `date`, `baseId`, `amount`, `type` are untouched, so every offering total
-- and monthly-report figure is unchanged.

-- AlterTable
ALTER TABLE "Offering" ADD COLUMN "activityId" TEXT;

-- CreateIndex
CREATE INDEX "Offering_activityId_idx" ON "Offering"("activityId");

-- AddForeignKey
ALTER TABLE "Offering" ADD CONSTRAINT "Offering_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "Activity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill. Link a (non-deleted) offering only when EXACTLY ONE non-deleted activity matches:
--   * same base: both base-scoped with equal "baseId", or both explicitly cross-base
--     ("isCrossBase" = true AND "baseId" IS NULL on both sides). A cross-base offering never
--     links to a base activity or vice versa; legacy rows with no base but isCrossBase=false skip.
--   * same calendar day: dates are stored as UTC timestamps, so compare the UTC date.
--   * service ≈ activity: lower(trim(service)) equals lower(trim(activity name)) or
--     lower(trim(activity type)) (e.g. service "Sunday Service" ↔ an activity of type
--     "Sunday Service" whatever its name).
-- Zero candidates (e.g. month-start batched transfers) or 2+ candidates (ambiguous) → stays NULL.
-- "updatedAt" is deliberately not touched.
WITH candidates AS (
    SELECT o."id" AS "offeringId", a."id" AS "activityId"
    FROM "Offering" o
    JOIN "Activity" a
      ON a."deletedAt" IS NULL
     AND a."date"::date = o."date"::date
     AND (
           (o."baseId" IS NOT NULL AND o."isCrossBase" = false
            AND a."baseId" = o."baseId" AND a."isCrossBase" = false)
        OR (o."baseId" IS NULL AND o."isCrossBase" = true
            AND a."baseId" IS NULL AND a."isCrossBase" = true)
         )
     AND (
           lower(btrim(o."service")) = lower(btrim(a."name"))
        OR lower(btrim(o."service")) = lower(btrim(a."type"))
         )
    WHERE o."deletedAt" IS NULL
      AND o."activityId" IS NULL
),
unique_match AS (
    SELECT "offeringId", min("activityId") AS "activityId"
    FROM candidates
    GROUP BY "offeringId"
    HAVING count(*) = 1
)
UPDATE "Offering" o
SET "activityId" = u."activityId"
FROM unique_match u
WHERE o."id" = u."offeringId";
