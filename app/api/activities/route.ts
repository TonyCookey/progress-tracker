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

function parseDay(value: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    const scope = await readScope(session);

    const { searchParams } = new URL(req.url);
    // "cross-base" = base-less activities only (S17 offering form's activity picker).
    const baseId = searchParams.get("baseId");
    const baseFilter = baseId === "cross-base" ? { baseId: null } : baseId ? { baseId } : {};
    // S17 picker: optional name search + result cap (default: no cap, as before).
    const search = searchParams.get("search")?.trim();
    const limitParam = parseInt(searchParams.get("limit") ?? "");
    const take = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, 100) : undefined;
    const includeArchived = allowArchived(scope, searchParams.get("includeArchived"));

    // Optional date window (S16, dashboard "Take attendance" prompt): ?from=YYYY-MM-DD&to=YYYY-MM-DD, `to` inclusive.
    const from = parseDay(searchParams.get("from"));
    const toDay = parseDay(searchParams.get("to"));
    const to = toDay ? new Date(toDay.getTime() + 24 * 60 * 60 * 1000) : null;

    const found = await prisma.activity.findMany({
      // Restricted callers: own base + cross-base (base-less) activities.
      where: {
        ...sharedBaseReadWhere(scope),
        ...baseFilter,
        ...(search ? { name: { contains: search, mode: "insensitive" as const } } : {}),
        ...notDeleted(includeArchived),
        ...(from || to ? { date: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}),
      },
      include: {
        base: true,
        groups: { select: { id: true, name: true, type: true } },
        _count: { select: { teenParticipation: { where: { attended: true } } } },
      },
      orderBy: {
        date: "desc",
      },
      take,
    });

    // markedCount = participation rows of any kind (present or absent). 0 = attendance
    // "Not recorded" (S16 #13) - distinct from "recorded, nobody present".
    const marked = found.length
      ? await prisma.activityParticipation.groupBy({ by: ["activityId"], where: { activityId: { in: found.map((a) => a.id) } }, _count: { _all: true } })
      : [];
    const markedById = new Map(marked.map((m) => [m.activityId, m._count._all]));
    const activities = found.map((a) => ({ ...a, markedCount: markedById.get(a.id) ?? 0 }));

    return NextResponse.json(activities);
  } catch (error) {
    return handleApiError(error);
  }
}
