import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession, requireRole, assertBaseAccess, handleApiError } from "@/lib/auth";
import { MANAGER_ROLES } from "@/lib/roles";
import { updateTeenSchema } from "@/lib/validation/teen";
import { parseOrThrow } from "@/lib/validation/parse";
import { contactOrder } from "@/lib/households";
import { notDeleted } from "@/lib/softDelete";
import { assertGroupsInBase, assertHouseholdInBase } from "@/lib/validateBaseRefs";
import { statusChange } from "@/lib/teens";
import { readScope, assertTeenRead, allowArchived, teenReadWhere } from "@/lib/access";

// Reads the session (headers), so it must never be prerendered at build time.
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await requireSession();
    const scope = await readScope(session);
    const { searchParams } = new URL(req.url);
    const includeArchived = allowArchived(scope, searchParams.get("includeArchived"));

    const teen = await prisma.teen.findFirst({
      where: { id: params.id, ...notDeleted(includeArchived) },
      include: {
        base: true,
        platoon: true,
        household: { include: { contacts: { orderBy: contactOrder } } },
        // A soft-deleted squad must not appear as one of this teen's active squads.
        squadMemberships: {
          where: { group: notDeleted(includeArchived) },
          include: { group: true },
        },
        activityParticipation: {
          where: { activity: notDeleted(includeArchived) },
          include: { activity: true },
          orderBy: { activity: { date: "asc" } },
        },
      },
    });

    if (!teen) {
      return NextResponse.json({ error: "Lieutenant not found" }, { status: 404 });
    }
    // Another base's teen is "not found" unless cross-base reads are on (S19).
    await assertTeenRead(scope, teen);

    // `platoon` is a to-one relation, so Prisma can't filter it out via `include`'s
    // `where` — null it out manually if that platoon was soft-deleted.
    const platoonDeleted = !includeArchived && !!teen.platoon?.deletedAt;
    const householdDeleted = !includeArchived && !!teen.household?.deletedAt;

    const siblings = teen.householdId
      ? await prisma.teen.findMany({
          where: { householdId: teen.householdId, id: { not: teen.id }, ...notDeleted(includeArchived), ...teenReadWhere(scope) },
        })
      : [];

    const attendance = teen.activityParticipation.map((p) => ({
      activityId: p.activityId,
      activityName: p.activity.name,
      date: p.activity.date,
      attended: p.attended,
    }));
    const attendedCount = attendance.filter((a) => a.attended).length;
    const attendanceRate = attendance.length ? Math.round((attendedCount / attendance.length) * 100) : null;

    return NextResponse.json({
      ...teen,
      platoon: platoonDeleted ? null : teen.platoon,
      household: householdDeleted ? null : teen.household,
      siblings,
      squads: teen.squadMemberships.map((membership) => membership.group),
      attendance,
      attendanceRate,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await requireRole(MANAGER_ROLES);
    const data = parseOrThrow(updateTeenSchema, await req.json());

    const existingTeen = await prisma.teen.findUnique({ where: { id: params.id } });
    if (!existingTeen) {
      return NextResponse.json({ error: "Lieutenant not found" }, { status: 404 });
    }
    // Check both the teen's current base and the target base, so a leader can't
    // edit another base's teen, and can't move a teen into a base they don't own.
    assertBaseAccess(session, existingTeen.baseId);
    assertBaseAccess(session, data.baseId);

    await assertGroupsInBase(data.platoonId ? [data.platoonId] : [], data.baseId, "platoonId");
    await assertGroupsInBase(data.squadIds ?? [], data.baseId, "squadIds");
    await assertHouseholdInBase(data.householdId, data.baseId);

    const updatedTeen = await prisma.teen.update({
      where: { id: params.id },
      data: {
        name: data.name,
        gender: data.gender,
        rank: data.rank,
        dateOfBirth: data.dateOfBirth,
        baseId: data.baseId,
        groupId: data.platoonId || null,
        phone: data.phone,
        address: data.address,
        school: data.school,
        guardianName: data.guardianName,
        guardianPhone: data.guardianPhone,
        dateJoined: data.dateJoined,
        ...statusChange(data.status, existingTeen),
        householdId: data.householdId || null,
        squadMemberships: {
          deleteMany: {}, // Clear previous
          create: (data.squadIds ?? []).map((groupId: string) => ({
            group: { connect: { id: groupId } },
          })),
        },
      },
    });

    return NextResponse.json(updatedTeen);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  try {
    await requireRole(["SUPERADMIN"]);

    await prisma.teen.update({
      where: { id: params.id },
      data: { deletedAt: new Date() },
    });

    return NextResponse.json({ message: "Lieutenant deleted" });
  } catch (error) {
    return handleApiError(error);
  }
}
