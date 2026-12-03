import type { Session } from "next-auth";
import { prisma } from "@/lib/prisma";
import { ApiError, assertBaseAccess } from "@/lib/auth";
import { isManager } from "@/lib/roles";
import { NO_BASE, teenReadWhere, type ReadScope } from "@/lib/accessScope";

export { baseReadWhere, sharedBaseReadWhere, listBaseId, teenReadWhere, groupReadWhere, activityReadWhere, type ReadScope } from "@/lib/accessScope";

// ---------------------------------------------------------------------------
// Read access across bases (S19). ONE rule for every read route/page:
//   - SUPERADMIN reads everything.
//   - BASE_ADMIN reads only their own base, always.
//   - Leaders (GENERAL/COLONEL/VOLUNTEER) see teens, groups and activities only through the
//     platoons/squads they lead or support (`scope.groupIds`). Other directories (people,
//     birthdays, aggregate analytics) are own-base unless Settings → Access has
//     `AppSettings.crossBaseReads` switched on.
// Writes are NOT governed by this — they stay on `assertBaseAccess` (lib/auth.ts).
// Don't add ad-hoc `role === "SUPERADMIN"` checks to read paths; use these helpers.
// ---------------------------------------------------------------------------

export const APP_SETTINGS_KEY = "default";

export async function getAppSettings() {
  const row = await prisma.appSettings.findUnique({ where: { key: APP_SETTINGS_KEY } });
  return { crossBaseReads: row?.crossBaseReads ?? false };
}

// Per-request cache: keyed on the session object a handler/page got for this request,
// so the setting is read at most once per request however many helpers use it.
const scopeCache = new WeakMap<Session, Promise<ReadScope>>();

/** Ids of the (non-archived) platoons/squads the user leads or supports. */
export async function ledGroupIds(session: Session): Promise<string[]> {
  const userId = session.user.id;
  const groups = await prisma.group.findMany({
    where: { deletedAt: null, OR: [{ leaderId: userId }, { support: { some: { userId } } }] },
    select: { id: true },
  });
  return groups.map((g) => g.id);
}

/** Write rule for an activity's details: managers by base; leaders only if every group is theirs. */
export async function assertActivityWrite(session: Session, activity: { baseId: string | null; isCrossBase: boolean }, groupIds: string[]) {
  assertBaseAccess(session, activity.isCrossBase ? null : activity.baseId);
  if (isManager(session.user.role)) return;
  if (!groupIds.length) throw new ApiError(403, "Choose at least one of your platoons or squads", { groupIds: ["Choose at least one of your platoons or squads"] });
  const own = await ledGroupIds(session);
  if (groupIds.some((id) => !own.includes(id))) {
    throw new ApiError(403, "You can only manage activities for your own platoons and squads");
  }
}

/** Who may take attendance: managers for their base / cross-base; leaders when one of their groups is attached. */
export async function canMarkActivity(session: Session, activity: { baseId: string | null; isCrossBase: boolean; groups: { id: string }[] }) {
  if (session.user.role === "SUPERADMIN") return true;
  if (!activity.isCrossBase && activity.baseId !== session.user.baseId) return false;
  if (isManager(session.user.role)) return true;
  const own = await ledGroupIds(session);
  return activity.groups.some((g) => own.includes(g.id));
}

/** Detail read of one teen: base rule + (for leaders) membership of one of their groups. */
export async function assertTeenRead(scope: ReadScope, teen: { id: string; baseId: string }) {
  if (!scope.groupIds) return assertBaseRead(scope, teen.baseId);
  if (!(await prisma.teen.count({ where: { id: teen.id, ...teenReadWhere(scope) } }))) throw new ApiError(404, "Not found");
}

export function assertActivityRead(scope: ReadScope, activity: { baseId: string | null; isCrossBase: boolean; groups: { id: string }[] }) {
  if (!scope.groupIds) return assertBaseRead(scope, activity.isCrossBase ? null : activity.baseId, { allowNullBase: true });
  if (!activity.groups.some((g) => scope.groupIds!.includes(g.id))) throw new ApiError(404, "Not found");
}

/** Extra analytics filter limiting a leader's figures to teens in their groups. */
export const leaderFilter = (scope: ReadScope) => (scope.groupIds ? { leaderGroupIds: scope.groupIds } : {});

export function readScope(session: Session): Promise<ReadScope> {
  const cached = scopeCache.get(session);
  if (cached) return cached;
  const superadmin = session.user.role === "SUPERADMIN";
  const ownBaseId = session.user.baseId ?? null;
  const promise = superadmin
    ? Promise.resolve({ allBases: true, ownBaseId, superadmin, groupIds: null })
    : isManager(session.user.role)
      ? Promise.resolve({ allBases: false, ownBaseId, superadmin, groupIds: null })
      : Promise.all([getAppSettings(), ledGroupIds(session)]).then(([{ crossBaseReads }, groupIds]) => ({ allBases: crossBaseReads, ownBaseId, superadmin, groupIds }));
  scopeCache.set(session, promise);
  return promise;
}

/**
 * Analytics default (S11 A4, unchanged): a missing `baseId` means "my own base" for
 * non-SUPERADMIN callers. When restricted they are pinned to it; when cross-base reads
 * are on they may pick another base. SUPERADMIN without a baseId = all bases (null).
 */
export function analyticsBaseId(scope: ReadScope, requested?: string | null): string | null {
  if (scope.superadmin) return requested || null;
  if (!scope.allBases) return scope.ownBaseId ?? NO_BASE;
  return requested || scope.ownBaseId;
}

/** Detail reads: 404 (not 403) for a record the caller may not see, so ids don't leak. */
export function assertBaseRead(scope: ReadScope, baseId: string | null | undefined, { allowNullBase = false } = {}) {
  if (scope.allBases) return;
  if (baseId == null ? allowNullBase : baseId === scope.ownBaseId) return;
  throw new ApiError(404, "Not found");
}

/** `?includeArchived=true` is honoured for SUPERADMIN only. */
export function allowArchived(scope: ReadScope, requested: boolean | string | null | undefined) {
  return scope.superadmin && (requested === true || requested === "true");
}
