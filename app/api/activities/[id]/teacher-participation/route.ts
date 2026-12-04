import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { requireSession, handleApiError, ApiError } from "@/lib/auth";
import { markTeacherParticipationSchema, bulkTeacherParticipationSchema } from "@/lib/validation/activity";
import { parseOrThrow } from "@/lib/validation/parse";
import { safeUserSelect } from "@/lib/users";
import { readScope, assertActivityRead, baseReadWhere, canMarkActivity } from "@/lib/access";

// Reads the session (headers), so it must never be prerendered at build time.
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await requireSession();
    const activityId = params.id;

    const activity = await prisma.activity.findUnique({ where: { id: activityId }, include: { groups: { select: { id: true } } } });
    if (!activity) {
      return NextResponse.json({ error: "Activity not found" }, { status: 404 });
    }
    const scope = await readScope(session);
    assertActivityRead(scope, activity);

    const userWhere = activity.isCrossBase || !activity.baseId ? { deletedAt: null, ...baseReadWhere(scope) } : { deletedAt: null, baseId: activity.baseId };

    const users = await prisma.user.findMany({
      // Base Admins aren't generals. One already marked present stays, so past registers
      // (e.g. of a general later made Base Admin) keep adding up.
      where: { AND: [userWhere, { OR: [{ role: { not: "BASE_ADMIN" } }, { teacherParticipation: { some: { activityId, attended: true } } }] }] },
      select: {
        ...safeUserSelect,
        teacherParticipation: {
          where: { activityId },
          select: { attended: true, id: true, role: true },
        },
      },
    });

    const result = users.map((user) => ({
      id: user.id,
      name: user.name,
      role: user.role,
      attended: user.teacherParticipation[0]?.attended ?? false,
      participationId: user.teacherParticipation[0]?.id ?? null,
      teachingRole: user.teacherParticipation[0]?.role ?? null,
    }));

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await requireSession();
    const activityId = params.id;
    const { userId, attended, role, notes } = parseOrThrow(markTeacherParticipationSchema, await req.json());

    const activity = await prisma.activity.findUnique({ where: { id: activityId }, include: { groups: { select: { id: true } } } });
    if (!activity) {
      return NextResponse.json({ error: "Activity not found" }, { status: 404 });
    }
    if (!(await canMarkActivity(session, activity))) throw new ApiError(403, "You can't take attendance for this activity");

    const [user, existing] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId } }),
      prisma.teacherParticipation.findFirst({ where: { activityId, userId } }),
    ]);

    if (user && session.user.role !== "SUPERADMIN" && user.baseId !== session.user.baseId) {
      throw new ApiError(403, "User is in another base", { userId: ["User is in another base"] });
    }

    // Only block *new* attendance records for a soft-deleted user; allow
    // correcting an already-recorded entry for a user who has since been removed.
    if (!existing && (!user || user.deletedAt)) {
      throw new ApiError(400, "User is not active", { userId: ["User is not active"] });
    }

    if (!existing && user?.role === "BASE_ADMIN") {
      throw new ApiError(400, "Base Admins aren't on the generals' register", { userId: ["Base Admins aren't on the generals' register"] });
    }

    // Cross-base activities admit any user; base-scoped activities admit only
    // users belonging to that base (mirrors the teen scope check).
    if (!existing && user && !activity.isCrossBase && activity.baseId && user.baseId !== activity.baseId) {
      throw new ApiError(400, "User is not in this activity's scope", { userId: ["User is not in this activity's scope"] });
    }

    let participation;
    if (existing) {
      participation = await prisma.teacherParticipation.update({
        where: { id: existing.id },
        data: { attended, role, notes },
      });
    } else {
      participation = await prisma.teacherParticipation.create({
        data: { activityId, userId, attended, role, notes },
      });
    }

    return NextResponse.json({ success: true, participation });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * Bulk save (S16): `{ marks: [{ userId, attended }] }`, max 1000 - the Generals tab of
 * the attendance register. Same rules as PATCH for every mark, one transaction, all or
 * nothing (`fieldErrors[userId]` on a rejected mark). Role/notes are left untouched.
 */
export async function PUT(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await requireSession();
    const activityId = params.id;
    const { marks } = parseOrThrow(bulkTeacherParticipationSchema, await req.json());

    const activity = await prisma.activity.findUnique({ where: { id: activityId }, include: { groups: { select: { id: true } } } });
    if (!activity) {
      return NextResponse.json({ error: "Activity not found" }, { status: 404 });
    }
    if (!(await canMarkActivity(session, activity))) throw new ApiError(403, "You can't take attendance for this activity");

    const byUser = new Map(marks.map((m) => [m.userId, m.attended]));
    const userIds = Array.from(byUser.keys());

    const result = await prisma.$transaction(async (tx) => {
      const [users, existing] = await Promise.all([
        tx.user.findMany({ where: { id: { in: userIds } }, select: { id: true, role: true, baseId: true, deletedAt: true } }),
        tx.teacherParticipation.findMany({ where: { activityId, userId: { in: userIds } }, select: { userId: true } }),
      ]);
      const userById = new Map(users.map((u) => [u.id, u]));
      const existingIds = new Set(existing.map((p) => p.userId));

      const fieldErrors: Record<string, string[]> = {};
      for (const userId of userIds) {
        const user = userById.get(userId);
        if (user && session.user.role !== "SUPERADMIN" && user.baseId !== session.user.baseId) {
          fieldErrors[userId] = ["User is in another base"];
          continue;
        }
        if (existingIds.has(userId)) continue;
        if (!user || user.deletedAt) fieldErrors[userId] = ["User is not active"];
        else if (user.role === "BASE_ADMIN") fieldErrors[userId] = ["Base Admins aren't on the generals' register"];
        else if (!activity.isCrossBase && activity.baseId && user.baseId !== activity.baseId) fieldErrors[userId] = ["User is not in this activity's scope"];
      }
      if (Object.keys(fieldErrors).length) {
        throw new ApiError(400, `${Object.keys(fieldErrors).length} mark(s) could not be saved`, fieldErrors);
      }

      const toCreate = userIds.filter((id) => !existingIds.has(id));
      const present = userIds.filter((id) => existingIds.has(id) && byUser.get(id));
      const absent = userIds.filter((id) => existingIds.has(id) && !byUser.get(id));
      if (toCreate.length) {
        await tx.teacherParticipation.createMany({ data: toCreate.map((userId) => ({ activityId, userId, attended: byUser.get(userId)! })) });
      }
      if (present.length) await tx.teacherParticipation.updateMany({ where: { activityId, userId: { in: present } }, data: { attended: true } });
      if (absent.length) await tx.teacherParticipation.updateMany({ where: { activityId, userId: { in: absent } }, data: { attended: false } });

      const presentCount = await tx.teacherParticipation.count({ where: { activityId, attended: true } });
      return { saved: userIds.length, created: toCreate.length, presentCount };
    });

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return handleApiError(error);
  }
}
