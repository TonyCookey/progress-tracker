import { prisma } from "@/lib/prisma";
import { NO_BASE, teenReadWhere, type ReadScope } from "@/lib/accessScope";
import { OFF_ROSTER_STATUSES } from "@/lib/teens";

// Computes the next occurrence of each person's birthday relative to today.
// Feb 29 birthdays are observed on Mar 1 in non-leap years so everyone gets
// exactly one birthday per year. Wraps into next year when this year's date
// has already passed.
function nextBirthdayExpr(dobColumn: string) {
  // make_date throws for Feb 29 in a non-leap year, so build it defensively
  // with a CASE that falls back to Mar 1 of the current (non-leap) year.
  return `
    CASE
      WHEN EXTRACT(MONTH FROM ${dobColumn}) = 2 AND EXTRACT(DAY FROM ${dobColumn}) = 29
        AND NOT (EXTRACT(YEAR FROM CURRENT_DATE)::int % 4 = 0 AND (EXTRACT(YEAR FROM CURRENT_DATE)::int % 100 != 0 OR EXTRACT(YEAR FROM CURRENT_DATE)::int % 400 = 0))
      THEN make_date(EXTRACT(YEAR FROM CURRENT_DATE)::int, 3, 1)
      ELSE make_date(EXTRACT(YEAR FROM CURRENT_DATE)::int, EXTRACT(MONTH FROM ${dobColumn})::int, EXTRACT(DAY FROM ${dobColumn})::int)
    END
  `;
}

function nextOccurrenceExpr(dobColumn: string) {
  const thisYear = nextBirthdayExpr(dobColumn);
  return `
    CASE
      WHEN ${thisYear} >= CURRENT_DATE THEN ${thisYear}
      ELSE ${thisYear} + INTERVAL '1 year'
    END
  `;
}

const GENERAL_ROLES = `'SUPERADMIN', 'BASE_ADMIN', 'GENERAL', 'COLONEL', 'VOLUNTEER'`;

// Teens: on the roster only (lib/teens.ts). Both teens and generals are limited to the
// bases the caller may read (`scope` from lib/access.ts readScope). The base id is passed
// as a bind parameter ($1), never interpolated; NULL = no restriction.
export async function getUpcomingBirthdays(scope: ReadScope) {
  const baseParam = scope.allBases ? null : (scope.ownBaseId ?? NO_BASE);
  const offRoster = OFF_ROSTER_STATUSES.map((s) => `'${s}'`).join(", ");
  const nextTeenBirthday = nextOccurrenceExpr(`t."dateOfBirth"`);
  const nextGeneralBirthday = nextOccurrenceExpr(`u."dateOfBirth"`);
  const nextGeneralAnniversary = nextOccurrenceExpr(`u."anniversaryDate"`);

  const [teens, generals, anniversaries] = await Promise.all([
    prisma.$queryRawUnsafe(`
      SELECT
        t.id,
        t.name,
        t."dateOfBirth",
        t."gender",
        t."rank",
        b.name AS "baseName",
        (${nextTeenBirthday})::date AS "nextBirthday",
        (${nextTeenBirthday}::date - CURRENT_DATE) AS "daysToNextBirthday"
      FROM "Teen" t
      JOIN "Base" b ON t."baseId" = b.id
      WHERE
        t."dateOfBirth" IS NOT NULL
        AND t."deletedAt" IS NULL
        AND t."status"::text NOT IN (${offRoster})
        AND ($1::text IS NULL OR t."baseId" = $1::text)
        AND (${nextTeenBirthday}::date - CURRENT_DATE) BETWEEN 0 AND 30
      ORDER BY "nextBirthday"
    `, baseParam),
    prisma.$queryRawUnsafe(`
      SELECT
        u.id,
        u.name,
        u."dateOfBirth",
        b.name AS "baseName",
        (${nextGeneralBirthday})::date AS "nextBirthday",
        (${nextGeneralBirthday}::date - CURRENT_DATE) AS "daysToNextBirthday"
      FROM "User" u
      JOIN "Base" b ON u."baseId" = b.id
      WHERE
        u."role" IN (${GENERAL_ROLES})
        AND u."dateOfBirth" IS NOT NULL
        AND u."deletedAt" IS NULL
        AND ($1::text IS NULL OR u."baseId" = $1::text)
        AND (${nextGeneralBirthday}::date - CURRENT_DATE) BETWEEN 0 AND 30
      ORDER BY "nextBirthday"
    `, baseParam),
    prisma.$queryRawUnsafe(`
      SELECT
        u.id,
        u.name,
        u."anniversaryDate",
        b.name AS "baseName",
        (${nextGeneralAnniversary})::date AS "nextAnniversary",
        (${nextGeneralAnniversary}::date - CURRENT_DATE) AS "daysToNextAnniversary"
      FROM "User" u
      JOIN "Base" b ON u."baseId" = b.id
      WHERE
        u."role" IN (${GENERAL_ROLES})
        AND u."anniversaryDate" IS NOT NULL
        AND u."deletedAt" IS NULL
        AND ($1::text IS NULL OR u."baseId" = $1::text)
        AND (${nextGeneralAnniversary}::date - CURRENT_DATE) BETWEEN 0 AND 30
      ORDER BY "nextAnniversary"
    `, baseParam),
  ]);

  // Leaders only see birthdays of teens in their own groups.
  if (scope.groupIds) {
    const own = await prisma.teen.findMany({ where: teenReadWhere(scope), select: { id: true } });
    const ids = new Set(own.map((t) => t.id));
    return { generals, teens: (teens as { id: string }[]).filter((t) => ids.has(t.id)), anniversaries };
  }
  return { generals, teens, anniversaries };
}
