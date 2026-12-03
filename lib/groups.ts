import { GroupType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { notDeleted } from "@/lib/softDelete";
import { safeUserSelect } from "@/lib/users";
import { activeWhere } from "@/lib/teens";
import { baseReadWhere, groupReadWhere, type ReadScope } from "@/lib/accessScope";

// `scope` (lib/access.ts readScope) limits the list to the bases the caller may read.
export function getGroups(type: GroupType, scope: ReadScope, includeArchived = false) {
  return prisma.group.findMany({
    where: { type: type ?? "SQUAD", ...(scope.groupIds ? groupReadWhere(scope) : baseReadWhere(scope)), ...notDeleted(includeArchived) },
    include: {
      leader: { select: safeUserSelect },
      base: true,
      // ACTIVE only, matching the analytics roster so "12 members" agrees everywhere.
      _count: {
        select: {
          teens: { where: activeWhere },
          members: { where: { teen: activeWhere } },
        },
      },
    },
    orderBy: { name: "asc" },
  });
}
