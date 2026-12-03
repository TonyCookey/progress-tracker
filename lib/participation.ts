import { Prisma, type Teen } from "@prisma/client";
import { OFF_ROSTER_STATUSES } from "@/lib/teens";

// ---------------------------------------------------------------------------
// Attendance registers (S16). Shared by the participation GET/PATCH/PUT routes so the
// list a leader sees and the marks the server accepts follow one rule.
//
// On the register for an activity dated D:
//   - not deleted, AND
//   - on the roster on D: status not LEFT/GRADUATED, or GRADUATED with graduatedAt > D,
//     or LEFT with leftAt > D (a teen who left/graduated after D still appears on that
//     past register, S15/S19), AND
//   - in the activity's scope: its platoons/squads when it has any, else its base, else
//     (cross-base) everyone;
//   - OR already marked for this activity (keeps past registers complete and shows
//     late-joiner "visitors" again after a reload).
// ---------------------------------------------------------------------------

type RegisterActivity = { id: string; date: Date; baseId: string | null; isCrossBase: boolean; groups: { id: string }[] };

/** Teen on the roster on `date` (ignores scope). */
export function rosterAtWhere(date: Date): Prisma.TeenWhereInput {
  return {
    OR: [
      { status: { notIn: OFF_ROSTER_STATUSES } },
      { status: "GRADUATED", graduatedAt: { gt: date } },
      { status: "LEFT", leftAt: { gt: date } },
    ],
  };
}

/** Teen in the activity's expected scope (groups → base → everyone). */
export function activityScopeWhere(activity: RegisterActivity): Prisma.TeenWhereInput {
  const groupIds = activity.groups.map((g) => g.id);
  if (groupIds.length) return { OR: [{ groupId: { in: groupIds } }, { squadMemberships: { some: { groupId: { in: groupIds } } } }] };
  if (activity.baseId && !activity.isCrossBase) return { baseId: activity.baseId };
  return {};
}

export function registerTeenWhere(activity: RegisterActivity): Prisma.TeenWhereInput {
  return {
    deletedAt: null,
    OR: [{ AND: [rosterAtWhere(activity.date), activityScopeWhere(activity)] }, { activityParticipation: { some: { activityId: activity.id } } }],
  };
}

/** Same as rosterAtWhere, for one loaded teen. */
export function onRosterAt(teen: Pick<Teen, "status" | "graduatedAt" | "leftAt">, date: Date) {
  if (teen.status === "GRADUATED") return !!teen.graduatedAt && teen.graduatedAt > date;
  if (teen.status === "LEFT") return !!teen.leftAt && teen.leftAt > date;
  return true;
}

/**
 * Why a *new* attendance row for this teen would be rejected, or null if it's allowed.
 * Existing rows can always be corrected (e.g. a teen who has since left).
 *
 * Scope: a cross-base activity admits any teen; any other activity admits teens of its
 * base. Group-scoped activities also admit same-base teens outside their platoons/squads
 * as visitors ("Add a teen not on this list", S16) - they are recorded as present but not
 * counted as *expected*, so turnout is unaffected. A teen from another base is still
 * rejected (e.g. a Bravo teen at an Alpha service).
 */
export function newMarkProblem(
  activity: RegisterActivity,
  teen: Pick<Teen, "baseId" | "deletedAt" | "status" | "graduatedAt" | "leftAt"> | null | undefined,
): string | null {
  if (!teen || teen.deletedAt || !onRosterAt(teen, activity.date)) return "Teen is not active";
  if (!activity.isCrossBase && activity.baseId && teen.baseId !== activity.baseId) return "Teen is not in this activity's scope";
  return null;
}
