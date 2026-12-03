import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireSession, assertBaseAccess, handleApiError, ApiError } from "@/lib/auth";
import { ledGroupIds } from "@/lib/access";
import { isManager } from "@/lib/roles";
import { onRosterWhere } from "@/lib/teens";
import { parseOrThrow } from "@/lib/validation/parse";

export const dynamic = "force-dynamic";

const addMembersSchema = z.object({
  teenIds: z.array(z.string().min(1)).min(1, "Choose at least one lieutenant").max(500),
  /** Managers only: confirm moving teens out of their current platoon. */
  move: z.boolean().optional().default(false),
});

// Managers: any group in their base. Leaders: only groups they lead or support.
async function loadGroup(id: string) {
  const session = await requireSession();
  const group = await prisma.group.findFirst({ where: { id, deletedAt: null } });
  if (!group) throw new ApiError(404, "Group not found");
  const manager = isManager(session.user.role);
  if (manager) assertBaseAccess(session, group.baseId);
  else if (!(await ledGroupIds(session)).includes(id)) throw new ApiError(403, "You can only add lieutenants to your own platoons and squads");
  return { group, manager };
}

/** Lieutenants in the group's base who could be added. Names only - not full profiles. */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  try {
    const { group, manager } = await loadGroup(params.id);
    const isPlatoon = group.type === "PLATOON";
    const teens = await prisma.teen.findMany({
      where: {
        ...onRosterWhere,
        baseId: group.baseId,
        ...(isPlatoon
          ? // `not` alone would drop NULLs (SQL), i.e. exactly the teens without a platoon.
            { OR: manager ? [{ groupId: null }, { groupId: { not: group.id } }] : [{ groupId: null }] }
          : { squadMemberships: { none: { groupId: group.id } } }),
      },
      select: { id: true, name: true, gender: true, platoon: { select: { name: true } } },
      orderBy: { name: "asc" },
    });
    return NextResponse.json(teens.map(({ platoon, ...t }) => ({ ...t, current: isPlatoon ? platoon : null })));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const { group, manager } = await loadGroup(params.id);
    const body = parseOrThrow(addMembersSchema, await req.json().catch(() => null));
    const teenIds = Array.from(new Set(body.teenIds));

    const added = await prisma.$transaction(async (tx) => {
      const teens = await tx.teen.findMany({ where: { id: { in: teenIds }, baseId: group.baseId, ...onRosterWhere }, select: { id: true, name: true, groupId: true } });
      if (teens.length !== teenIds.length) throw new ApiError(400, "Some of these lieutenants aren't on this base's roster");

      if (group.type === "SQUAD") {
        return (await tx.groupMember.createMany({ data: teenIds.map((teenId) => ({ teenId, groupId: group.id })), skipDuplicates: true })).count;
      }

      const elsewhere = teens.filter((t) => t.groupId && t.groupId !== group.id);
      if (elsewhere.length && !manager) throw new ApiError(403, "Only a Base Admin or Super Admin can move a lieutenant between platoons");
      if (elsewhere.length && !body.move) throw new ApiError(409, `${elsewhere.length} already in another platoon`);

      const { count } = await tx.teen.updateMany({
        // Re-checked in the write so a teen placed elsewhere meanwhile isn't silently moved.
        where: { id: { in: teenIds }, ...(body.move && manager ? {} : { OR: [{ groupId: null }, { groupId: group.id }] }) },
        data: { groupId: group.id },
      });
      if (count !== teenIds.length) throw new ApiError(409, "Someone else just placed one of these lieutenants. Refresh and try again.");
      return count;
    });

    return NextResponse.json({ added });
  } catch (error) {
    return handleApiError(error);
  }
}
