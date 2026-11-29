import { prisma } from "@/lib/prisma";
import { notDeleted } from "@/lib/softDelete";
import { sharedBaseReadWhere, type ReadScope } from "@/lib/accessScope";

// Restricted callers see their own base's households plus base-less ones.
export function getHouseholds(scope: ReadScope, includeArchived = false) {
  return prisma.household.findMany({
    where: { ...sharedBaseReadWhere(scope), ...notDeleted(includeArchived) },
    include: {
      base: true,
      teens: { where: notDeleted(includeArchived) },
    },
    orderBy: { name: "asc" },
  });
}
