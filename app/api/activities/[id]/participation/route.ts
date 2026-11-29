import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { requireSession, assertBaseAccess, handleApiError, ApiError } from "@/lib/auth";
import { markParticipationSchema, bulkParticipationSchema } from "@/lib/validation/activity";
import { parseOrThrow } from "@/lib/validation/parse";
import { readScope, assertBaseRead, baseReadWhere } from "@/lib/access";
import { registerTeenWhere, rosterAtWhere, newMarkProblem } from "@/lib/participation";

// Reads the session (headers), so it must never be prerendered at build time.
export const dynamic = "force-dynamic";

async function loadActivity(activityId: string) {
  const activity = await prisma.activity.findUnique({
    where: { id: activityId },
    include: { groups: { select: { id: true } } },
  });
  if (!activity) throw new ApiError(404, "Activity not found");
  return activity;
}

// Writes: base leaders may only mark their own base's activities; cross-base activities
// are open to any signed-in leader (unchanged from the original PATCH).
function assertCanMark(session: Awaited<ReturnType<typeof requireSession>>, activity: { isCrossBase: boolean; baseId: string | null }) {
  if (!activity.isCrossBase) assertBaseAccess(session, activity.baseId);
}

/**
 * GET → the register (see lib/participation.ts for who is on it).
 * GET ?candidates=<name> → up to 20 teens NOT on the register who could be added as
 *   late joiners/visitors: same base as the activity (any readable base for a cross-base
 *   one), on the roster on the activity date, readable by the caller (lib/access.ts).
 */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await requireSession();
    const activityId = params.id;
    const activity = await loadActivity(activityId);
    const scope = await readScope(session);
    assertBaseRead(scope, activity.isCrossBase ? null : activity.baseId, { allowNullBase: true });

    const candidates = new URL(req.url).searchParams.get("candidates");
    if (candidates !== null) {
      // Exclude by id rather than `NOT: registerTeenWhere(...)`: SQL NOT over
      // `groupId IN (...)` is NULL for teens without a platoon, which would hide them.
      const onRegister = await prisma.teen.findMany({ where: registerTeenWhere(activity), select: { id: true } });
      const teens = await prisma.teen.findMany({
        where: {
          AND: [
            { deletedAt: null, name: { contains: candidates.trim(), mode: "insensitive" } },
            baseReadWhere(scope),
            !activity.isCrossBase && activity.baseId ? { baseId: activity.baseId } : {},
            rosterAtWhere(activity.date),
            { id: { notIn: onRegister.map((t) => t.id) } },
          ],
        },
        select: { id: true, name: true, gender: true, imageKey: true, platoon: { select: { id: true, name: true } } },
        orderBy: { name: "asc" },
        take: 20,
      });
      return NextResponse.json(teens);
    }

    const groupIds = activity.groups.map((g) => g.id);
    const teens = await prisma.teen.findMany({
      where: registerTeenWhere(activity),
      select: {
        id: true,
        name: true,
        gender: true,
        imageKey: true,
        baseId: true,
        status: true,
        groupId: true,
        platoon: { select: { id: true, name: true } },
        squadMemberships: groupIds.length ? { where: { groupId: { in: groupIds } }, select: { groupId: true } } : false,
        activityParticipation: { where: { activityId }, select: { attended: true, id: true } },
      },
      orderBy: { name: "asc" },
    });

    const result = teens.map((teen) => {
      const inScope = groupIds.length
        ? (!!teen.groupId && groupIds.includes(teen.groupId)) || (teen.squadMemberships?.length ?? 0) > 0
        : activity.isCrossBase || !activity.baseId || teen.baseId === activity.baseId;
      return {
        id: teen.id,
        name: teen.name,
        gender: teen.gender,
        imageKey: teen.imageKey,
        status: teen.status,
        platoon: teen.platoon,
        attended: teen.activityParticipation[0]?.attended ?? false,
        participationId: teen.activityParticipation[0]?.id ?? null,
        // Marked but outside the activity's platoons/squads - added as a late joiner.
        visitor: !inScope,
      };
    });

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await requireSession();
    const activityId = params.id;
    const { teenId, attended, notes } = parseOrThrow(markParticipationSchema, await req.json());

    const activity = await loadActivity(activityId);
    assertCanMark(session, activity);

    const [teen, existing] = await Promise.all([
      prisma.teen.findUnique({ where: { id: teenId } }),
      prisma.activityParticipation.findFirst({ where: { activityId, teenId } }),
    ]);

    // Only block *new* attendance records; an already-recorded entry can always be
    // corrected (e.g. for a teen who has since left/been removed).
    if (!existing) {
      const problem = newMarkProblem(activity, teen);
      if (problem) throw new ApiError(400, problem, { teenId: [problem] });
    }

    const participation = existing
      ? await prisma.activityParticipation.update({ where: { id: existing.id }, data: { attended, notes } })
      : await prisma.activityParticipation.create({ data: { activityId, teenId, attended, notes } });

    return NextResponse.json({ success: true, participation });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * Bulk save (S16): `{ marks: [{ teenId, attended }] }`, max 1000. Same base/scope rules
 * as PATCH, applied to every mark, in one transaction - all or nothing. A rejected mark
 * makes the whole request 400 with `fieldErrors[teenId]`, so the client can drop just
 * those rows and resend the rest. Notes on existing rows are left untouched.
 */
export async function PUT(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await requireSession();
    const activityId = params.id;
    const { marks } = parseOrThrow(bulkParticipationSchema, await req.json());

    const activity = await loadActivity(activityId);
    assertCanMark(session, activity);

    // Last mark wins if a teen appears twice.
    const byTeen = new Map(marks.map((m) => [m.teenId, m.attended]));
    const teenIds = Array.from(byTeen.keys());

    const result = await prisma.$transaction(async (tx) => {
      const [teens, existing] = await Promise.all([
        tx.teen.findMany({
          where: { id: { in: teenIds } },
          select: { id: true, baseId: true, deletedAt: true, status: true, graduatedAt: true, leftAt: true },
        }),
        tx.activityParticipation.findMany({ where: { activityId, teenId: { in: teenIds } }, select: { teenId: true } }),
      ]);
      const teenById = new Map(teens.map((t) => [t.id, t]));
      const existingIds = new Set(existing.map((p) => p.teenId));

      const fieldErrors: Record<string, string[]> = {};
      for (const teenId of teenIds) {
        if (existingIds.has(teenId)) continue;
        const problem = newMarkProblem(activity, teenById.get(teenId));
        if (problem) fieldErrors[teenId] = [problem];
      }
      if (Object.keys(fieldErrors).length) {
        throw new ApiError(400, `${Object.keys(fieldErrors).length} mark(s) could not be saved`, fieldErrors);
      }

      const toCreate = teenIds.filter((id) => !existingIds.has(id));
      const present = teenIds.filter((id) => existingIds.has(id) && byTeen.get(id));
      const absent = teenIds.filter((id) => existingIds.has(id) && !byTeen.get(id));
      if (toCreate.length) {
        await tx.activityParticipation.createMany({ data: toCreate.map((teenId) => ({ activityId, teenId, attended: byTeen.get(teenId)! })) });
      }
      if (present.length) await tx.activityParticipation.updateMany({ where: { activityId, teenId: { in: present } }, data: { attended: true } });
      if (absent.length) await tx.activityParticipation.updateMany({ where: { activityId, teenId: { in: absent } }, data: { attended: false } });

      const presentCount = await tx.activityParticipation.count({ where: { activityId, attended: true } });
      return { saved: teenIds.length, created: toCreate.length, presentCount };
    });

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return handleApiError(error);
  }
}
