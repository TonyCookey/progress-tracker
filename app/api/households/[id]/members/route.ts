import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole, assertBaseAccess, handleApiError, ApiError } from "@/lib/auth";
import { MANAGER_ROLES } from "@/lib/roles";
import { onRosterWhere } from "@/lib/teens";
import { parseOrThrow } from "@/lib/validation/parse";

export const dynamic = "force-dynamic";

const addMembersSchema = z.object({
  teenIds: z.array(z.string().min(1)).min(1, "Choose at least one lieutenant").max(500),
  /** Confirms moving teens out of their current household. */
  move: z.boolean().optional().default(false),
});

// Base-less households are shared: a Base Admin may add their own base's teens, a Super Admin anyone's.
async function loadHousehold(id: string) {
  const session = await requireRole(MANAGER_ROLES);
  const household = await prisma.household.findFirst({ where: { id, deletedAt: null } });
  if (!household) throw new ApiError(404, "Household not found");
  if (household.baseId) assertBaseAccess(session, household.baseId);
  const baseId = household.baseId ?? (session.user.role === "SUPERADMIN" ? undefined : session.user.baseId);
  if (baseId === null) throw new ApiError(403, "You do not have access to this base");
  return { household, teenWhere: { ...onRosterWhere, baseId } };
}

// A link to a deleted household doesn't count as having one.
const inAnotherHousehold = (id: string) => ({ householdId: { not: id }, household: { deletedAt: null } });

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  try {
    const { household, teenWhere } = await loadHousehold(params.id);
    const teens = await prisma.teen.findMany({
      // `not` alone would drop NULLs (SQL), i.e. exactly the teens without a household.
      where: { ...teenWhere, OR: [{ householdId: null }, { householdId: { not: household.id } }] },
      select: { id: true, name: true, household: { select: { name: true, deletedAt: true } } },
      orderBy: { name: "asc" },
    });
    return NextResponse.json(teens.map(({ household: h, ...t }) => ({ ...t, current: h && !h.deletedAt ? { name: h.name } : null })));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const { household, teenWhere } = await loadHousehold(params.id);
    const body = parseOrThrow(addMembersSchema, await req.json().catch(() => null));
    const teenIds = Array.from(new Set(body.teenIds));

    const added = await prisma.$transaction(async (tx) => {
      const where = { ...teenWhere, id: { in: teenIds } };
      if ((await tx.teen.count({ where })) !== teenIds.length) throw new ApiError(400, "Some of these lieutenants aren't on this base's roster");
      const elsewhere = await tx.teen.count({ where: { ...where, ...inAnotherHousehold(household.id) } });
      if (elsewhere && !body.move) throw new ApiError(409, `${elsewhere} already in another household`);
      return (await tx.teen.updateMany({ where: { id: { in: teenIds } }, data: { householdId: household.id } })).count;
    });

    return NextResponse.json({ added });
  } catch (error) {
    return handleApiError(error);
  }
}
