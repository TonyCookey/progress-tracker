import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession, assertBaseAccess, handleApiError } from "@/lib/auth";
import { createActivitySchema } from "@/lib/validation/activity";
import { parseOrThrow } from "@/lib/validation/parse";
import { notDeleted } from "@/lib/softDelete";
import { assertGroupsInBase, assertGroupsExist } from "@/lib/validateBaseRefs";
import { readScope, sharedBaseReadWhere, allowArchived } from "@/lib/access";

// Reads the session (headers), so it must never be prerendered at build time.
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();
    const body = parseOrThrow(createActivitySchema, await req.json());
    const { name, description, type, date, platoonId, platoonIds, squadIds } = body;

    const isCrossBase = body.baseId === "cross-base" ? true : body.isCrossBase;
    const baseId = isCrossBase ? null : body.baseId;

    if (!isCrossBase) {
      assertBaseAccess(session, baseId);
    } else if (session.user.role !== "SUPERADMIN") {
      assertBaseAccess(session, null);
    }

    // An activity can be for several platoons and several squads at once.
    const groupIds = Array.from(new Set([...(platoonId ? [platoonId] : []), ...platoonIds, ...squadIds]));

    // A base-scoped activity may only attach its own base's groups; a cross-base
    // activity may span groups from any base, so just check they exist.
    if (baseId) await assertGroupsInBase(groupIds, baseId, "groupIds");
    else await assertGroupsExist(groupIds, "groupIds");

    const activity = await prisma.activity.create({
      data: {
        name,
        description: description ?? undefined,
        type,
        date,
        baseId,
        isCrossBase,
        groups: {
          connect: groupIds.map((id) => ({ id })),
        },
      },
      include: {
        groups: true,
      },
    });

    return NextResponse.json(activity, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    const scope = await readScope(session);

    const { searchParams } = new URL(req.url);
    const baseId = searchParams.get("baseId");
    const includeArchived = allowArchived(scope, searchParams.get("includeArchived"));

    const activities = await prisma.activity.findMany({
      // Restricted callers: own base + cross-base (base-less) activities.
      where: { ...sharedBaseReadWhere(scope), ...(baseId ? { baseId } : {}), ...notDeleted(includeArchived) },
      include: {
        base: true,
        groups: { select: { id: true, name: true, type: true } },
        _count: { select: { teenParticipation: { where: { attended: true } } } },
      },
      orderBy: {
        date: "desc",
      },
    });

    return NextResponse.json(activities);
  } catch (error) {
    return handleApiError(error);
  }
}
