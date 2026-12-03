import { prisma } from "@/lib/prisma";
import { notDeleted } from "@/lib/softDelete";
import type { HouseholdContactInput } from "@/lib/validation/household";
import { sharedBaseReadWhere, teenReadWhere, type ReadScope } from "@/lib/accessScope";

/** Primary contact first, then the order they were entered. */
export const contactOrder = [{ isPrimary: "desc" as const }, { sortOrder: "asc" as const }];

/** Prisma data for a household's contacts, guaranteeing exactly one primary. */
export function contactData(contacts: HouseholdContactInput[]) {
  const primary = Math.max(0, contacts.findIndex((c) => c.isPrimary));
  const rows = contacts.map((c, i) => ({ ...c, isPrimary: i === primary, sortOrder: i }));
  return {
    rows,
    // Legacy columns, kept in step with the primary contact.
    mirror: { primaryContactName: rows[primary]?.name ?? null, primaryContactPhone: rows[primary]?.phone ?? null },
  };
}

// Restricted callers see their own base's households plus base-less ones.
export function getHouseholds(scope: ReadScope, includeArchived = false) {
  return prisma.household.findMany({
    where: { ...sharedBaseReadWhere(scope),
      ...notDeleted(includeArchived),
      // Leaders: only households of teens in their groups.
      ...(scope.groupIds ? { teens: { some: { ...notDeleted(includeArchived), ...teenReadWhere(scope) } } } : {}),
    },
    include: {
      base: true,
      contacts: { orderBy: contactOrder },
      teens: { where: { ...notDeleted(includeArchived), ...teenReadWhere(scope) } },
    },
    orderBy: { name: "asc" },
  });
}
