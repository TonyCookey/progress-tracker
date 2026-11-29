import type { Session } from "next-auth";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/auth";
import { NO_BASE, type ReadScope } from "@/lib/accessScope";

export { baseReadWhere, sharedBaseReadWhere, listBaseId, type ReadScope } from "@/lib/accessScope";

// ---------------------------------------------------------------------------
// Read access across bases (S19). ONE rule for every read route/page:
//   - SUPERADMIN reads everything.
//   - Everyone else reads only their own base, unless Settings → Access has
//     `AppSettings.crossBaseReads` switched on, in which case they read all bases.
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

export function readScope(session: Session): Promise<ReadScope> {
  const cached = scopeCache.get(session);
  if (cached) return cached;
  const superadmin = session.user.role === "SUPERADMIN";
  const ownBaseId = session.user.baseId ?? null;
  const promise = superadmin
    ? Promise.resolve({ allBases: true, ownBaseId, superadmin })
    : getAppSettings().then(({ crossBaseReads }) => ({ allBases: crossBaseReads, ownBaseId, superadmin }));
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
