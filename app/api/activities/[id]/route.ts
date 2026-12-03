import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession, requireRole, assertBaseAccess, handleApiError } from "@/lib/auth";
import { createActivitySchema } from "@/lib/validation/activity";
import { parseOrThrow } from "@/lib/validation/parse";
import { isManager } from "@/lib/roles";
import { notDeleted } from "@/lib/softDelete";
import { assertGroupsInBase, assertGroupsExist } from "@/lib/validateBaseRefs";
import { readScope, assertActivityRead, assertActivityWrite, canMarkActivity, allowArchived } from "@/lib/access";

// Reads the session (headers), so it must never be prerendered at build time.
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await requireSession();
    const scope = await readScope(session);
    const { searchParams } = new URL(req.url);
    const includeArchived = allowArchived(scope, searchParams.get("includeArchived"));

    const activity = await prisma.activity.findFirst({
      where: { id: params.id, ...notDeleted(includeArchived) },
      include: {
        base: true,
        groups: true,
        // S17: what was given at this activity. A linked offering is always in the
        // activity's own base (lib/offerings.ts), so the activity's read check covers it.
        offerings: {
          where: notDeleted(false),
          select: { id: true, amount: true, type: true, date: true, service: true, notes: true },
          orderBy: { createdAt: "asc" },
        },
      },
    });

    if (!activity) {
      return NextResponse.json({ error: "Activity not found" }, { status: 404 });
    }
    assertActivityRead(scope, activity);

    const offeringsTotal = activity.offerings.reduce((sum, o) => sum + Number(o.amount), 0);
    const manager = isManager(session.user.role);
    const permissions = {
      edit: await assertActivityWrite(session, activity, activity.groups.map((g) => g.id)).then(() => true, () => false),
      mark: await canMarkActivity(session, activity),
      offerings: manager && (session.user.role === "SUPERADMIN" || activity.baseId === session.user.baseId),
      remove: session.user.role === "SUPERADMIN",
    };
    // Offerings are for managers only.
    return NextResponse.json({ ...activity, offerings: manager ? activity.offerings : [], offeringsTotal: manager ? offeringsTotal : 0, permissions });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await requireSession();
    const body = parseOrThrow(createActivitySchema, await req.json());
    const { name, description, type, date, platoonId, platoonIds, squadIds } = body;

    const existingActivity = await prisma.activity.findUnique({ where: { id: params.id }, include: { groups: { select: { id: true } } } });
    if (!existingActivity) return NextResponse.json({ error: "Activity not found" }, { status: 404 });

    const isCrossBase = body.baseId === "cross-base" ? true : body.isCrossBase;
    const baseId = isCrossBase ? null : body.baseId;

    // An activity can be for several platoons and several squads at once.
    const groupIds = Array.from(new Set([...(platoonId ? [platoonId] : []), ...platoonIds, ...squadIds]));
    // Both what it was and what it becomes must be theirs to manage.
    await assertActivityWrite(session, existingActivity, existingActivity.groups.map((g) => g.id));
    await assertActivityWrite(session, { baseId: baseId ?? null, isCrossBase }, groupIds);

    // A base-scoped activity may only attach its own base's groups; a cross-base
    // activity may span groups from any base, so just check they exist.
    if (baseId) await assertGroupsInBase(groupIds, baseId, "groupIds");
    else await assertGroupsExist(groupIds, "groupIds");

    const updatedActivity = await prisma.activity.update({
      where: { id: params.id },
      data: {
        name,
        description: description ?? undefined,
        type,
        date,
        baseId,
        isCrossBase,
        groups: { set: groupIds.map((id) => ({ id })) },
      },
      include: { groups: true },
    });

    return NextResponse.json(updatedActivity);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await requireRole(["SUPERADMIN"]);

    const activity = await prisma.activity.findUnique({ where: { id: params.id } });
    if (!activity) return NextResponse.json({ error: "Activity not found" }, { status: 404 });

    assertBaseAccess(session, activity.isCrossBase ? null : activity.baseId);

    await prisma.activity.update({
      where: { id: params.id },
      data: { deletedAt: new Date() },
    });

    return NextResponse.json({ message: "Activity deleted" });
  } catch (error) {
    return handleApiError(error);
  }
}
