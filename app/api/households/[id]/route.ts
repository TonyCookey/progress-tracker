import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole, requireSession, assertBaseAccess, handleApiError, ApiError } from "@/lib/auth";
import { MANAGER_ROLES } from "@/lib/roles";
import { contactData, contactOrder } from "@/lib/households";
import { updateHouseholdSchema } from "@/lib/validation/household";
import { parseOrThrow } from "@/lib/validation/parse";
import { notDeleted } from "@/lib/softDelete";
import { readScope, assertBaseRead, allowArchived, teenReadWhere } from "@/lib/access";

// Reads the session (headers), so it must never be prerendered at build time.
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await requireSession();
    const scope = await readScope(session);
    const { searchParams } = new URL(req.url);
    const includeArchived = allowArchived(scope, searchParams.get("includeArchived"));

    const household = await prisma.household.findFirst({
      where: { id: params.id, ...notDeleted(includeArchived) },
      include: {
        base: true,
        contacts: { orderBy: contactOrder },
        teens: { orderBy: { name: "asc" }, where: { ...notDeleted(includeArchived), ...teenReadWhere(scope) } },
      },
    });

    if (!household) return NextResponse.json({ error: "Household not found" }, { status: 404 });
    // Base-less households are shared by every base.
    if (scope.groupIds && !household.teens.length) return NextResponse.json({ error: "Household not found" }, { status: 404 });
    assertBaseRead(scope, household.baseId, { allowNullBase: true });

    return NextResponse.json(household);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await requireRole(MANAGER_ROLES);
    const data = parseOrThrow(updateHouseholdSchema, await req.json());

    const existingHousehold = await prisma.household.findUnique({ where: { id: params.id } });
    if (!existingHousehold) return NextResponse.json({ error: "Household not found" }, { status: 404 });

    assertBaseAccess(session, existingHousehold.baseId);
    assertBaseAccess(session, data.baseId);

    if (data.baseId && data.baseId !== existingHousehold.baseId) {
      const elsewhere = await prisma.teen.count({ where: { householdId: params.id, deletedAt: null, baseId: { not: data.baseId } } });
      if (elsewhere) {
        const message = `${elsewhere} of its lieutenants ${elsewhere === 1 ? "is" : "are"} in another base`;
        throw new ApiError(409, message, { baseId: [message] });
      }
    }

    const contacts = data.contacts && contactData(data.contacts);

    const updatedHousehold = await prisma.household.update({
      where: { id: params.id },
      data: {
        name: data.name,
        address: data.address ?? undefined,
        ...(contacts ? { ...contacts.mirror, contacts: { deleteMany: {}, create: contacts.rows } } : {}),
        baseId: data.baseId ?? null,
      },
      include: { contacts: { orderBy: contactOrder } },
    });

    return NextResponse.json(updatedHousehold);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await requireRole(["SUPERADMIN"]);

    const household = await prisma.household.findUnique({ where: { id: params.id } });
    if (!household) return NextResponse.json({ error: "Household not found" }, { status: 404 });
    assertBaseAccess(session, household.baseId);

    const activeMemberCount = await prisma.teen.count({ where: { householdId: params.id, deletedAt: null } });
    if (activeMemberCount > 0) {
      return NextResponse.json({ error: "Reassign teens before deleting this household" }, { status: 409 });
    }

    await prisma.household.update({
      where: { id: params.id },
      data: { deletedAt: new Date() },
    });

    return NextResponse.json({ message: "Household deleted" });
  } catch (error) {
    return handleApiError(error);
  }
}
