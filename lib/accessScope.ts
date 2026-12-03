import type { Prisma } from "@prisma/client";

// Pure read-scope helpers with no imports, so data modules (lib/users.ts, lib/groups.ts…)
// can use them without an import cycle through lib/auth.ts. Import from "@/lib/access".

export type ReadScope = {
  /** true → no base restriction on reads. */
  allBases: boolean;
  /** The caller's own base (always set for non-SUPERADMIN). */
  ownBaseId: string | null;
  superadmin: boolean;
  /**
   * null → not limited to groups (managers). Otherwise the caller is a leader, and teens,
   * groups and activities are limited to these platoons/squads.
   */
  groupIds: string[] | null;
};

/** Teens the caller may see. Spread last-safe: wrapped in AND. Combine with the base rule. */
export function teenReadWhere(scope: ReadScope): { AND?: Prisma.TeenWhereInput[] } {
  if (!scope.groupIds) return {};
  return { AND: [{ OR: [{ groupId: { in: scope.groupIds } }, { squadMemberships: { some: { groupId: { in: scope.groupIds } } } }] }] };
}

export function groupReadWhere(scope: ReadScope): { id?: { in: string[] } } {
  return scope.groupIds ? { id: { in: scope.groupIds } } : {};
}

/** Leaders: activities attached to one of their groups. Others: own base + cross-base. */
export function activityReadWhere(scope: ReadScope): Prisma.ActivityWhereInput {
  return scope.groupIds ? { AND: [{ groups: { some: { id: { in: scope.groupIds } } } }] } : sharedBaseReadWhere(scope);
}

// A restricted caller with no base must match nothing (never fall through to "all").
export const NO_BASE = "__no_base__";

/**
 * Prisma `where` fragment restricting a list to the bases the caller may read
 * (models with a required `baseId`: Teen, User, Group…). `{}` when unrestricted.
 */
export function baseReadWhere(scope: ReadScope): { baseId?: string } {
  if (scope.allBases) return {};
  return { baseId: scope.ownBaseId ?? NO_BASE };
}

/**
 * Same, for models whose `baseId` is nullable (Activity, Household…): restricted callers
 * also see base-less records (cross-base activities, base-less households) — those belong
 * to everyone. Wrapped in `AND` so it can be spread next to a caller's own `OR`.
 */
export function sharedBaseReadWhere(scope: ReadScope): { AND?: { OR: ({ baseId: string } | { baseId: null })[] }[] } {
  if (scope.allBases) return {};
  const baseId = scope.ownBaseId ?? NO_BASE;
  return { AND: [{ OR: [{ baseId }, { baseId: null }] }] };
}

/**
 * For list endpoints that take an optional `?baseId=` filter: restricted callers are
 * pinned to their own base whatever they ask for; unrestricted callers get what they
 * asked for ("" / undefined → all bases).
 */
export function listBaseId(scope: ReadScope, requested?: string | null): string | undefined {
  if (!scope.allBases) return scope.ownBaseId ?? NO_BASE;
  return requested?.trim() || undefined;
}

