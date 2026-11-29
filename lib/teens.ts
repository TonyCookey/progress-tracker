import type { TeenStatus } from "@prisma/client";

// Statuses that take a teen off the current roster: they no longer count towards
// membership, attendance rosters or group sizes, but all their history is kept.
export const OFF_ROSTER_STATUSES: TeenStatus[] = ["LEFT", "GRADUATED"];

export const TEEN_STATUS_LABEL: Record<TeenStatus, string> = {
  ACTIVE: "Active",
  INACTIVE: "Inactive",
  LEFT: "Left",
  GRADUATED: "Graduated",
};

// ---------------------------------------------------------------------------
// Roster definitions (S19) — use these everywhere instead of ad-hoc status filters.
//   on roster = not deleted AND status not in (LEFT, GRADUATED)  → INACTIVE is included.
//               Dashboard "Lieutenants" count, default lieutenants list, birthdays,
//               group-delete checks, attendance-taking lists.
//   active    = on roster AND status ACTIVE.
//               Monthly report "Estimated membership", group sizes, analytics denominators.
// ---------------------------------------------------------------------------

/** Prisma `where` fragment: teens still on the roster (any status but Left/Graduated). */
export const onRosterWhere = { deletedAt: null, status: { notIn: OFF_ROSTER_STATUSES } };

/** Prisma `where` fragment: active teens (on the roster AND status ACTIVE). */
export const activeWhere = { deletedAt: null, status: "ACTIVE" as const };

/**
 * Prisma `where` fragment: teens who were members at `end` (exclusive) — had joined
 * (`dateJoined ?? createdAt` < end), aren't deleted, and hadn't left/graduated before
 * `end`. A LEFT/GRADUATED teen with no recorded date counts as already gone.
 * INACTIVE has no history, so a teen who is INACTIVE *today* is excluded from every
 * month — an accepted approximation (S19 §5).
 */
export function memberAtWhere(end: Date) {
  return {
    deletedAt: null,
    status: { not: "INACTIVE" as const },
    AND: [
      { OR: [{ dateJoined: { lt: end } }, { dateJoined: null, createdAt: { lt: end } }] },
      { OR: [{ graduatedAt: { gte: end } }, { graduatedAt: null, status: { not: "GRADUATED" as const } }] },
      { OR: [{ leftAt: { gte: end } }, { leftAt: null, status: { not: "LEFT" as const } }] },
    ],
  };
}

/**
 * Status update + matching graduation/leaving dates, so they never drift apart.
 * `graduatedAt` is set on becoming GRADUATED, `leftAt` on becoming LEFT; each is cleared
 * when the status moves to anything else.
 */
export function statusChange(
  next: TeenStatus | undefined,
  current: { status: TeenStatus; graduatedAt: Date | null; leftAt?: Date | null },
) {
  if (!next || next === current.status) return {};
  if (next === "GRADUATED") return { status: next, graduatedAt: current.graduatedAt ?? new Date(), leftAt: null };
  if (next === "LEFT") return { status: next, leftAt: current.leftAt ?? new Date(), graduatedAt: null, graduationNote: null };
  return { status: next, graduatedAt: null, graduationNote: null, leftAt: null };
}
