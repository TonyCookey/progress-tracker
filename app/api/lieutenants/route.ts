// app/api/teens/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole, requireSession, assertBaseAccess, handleApiError } from "@/lib/auth";
import { MANAGER_ROLES } from "@/lib/roles";
import { createTeenSchema } from "@/lib/validation/teen";
import { parseOrThrow } from "@/lib/validation/parse";
import { notDeleted } from "@/lib/softDelete";
import { assertGroupsInBase, assertHouseholdInBase } from "@/lib/validateBaseRefs";
import { onRosterWhere } from "@/lib/teens";
import { readScope, listBaseId, allowArchived, teenReadWhere } from "@/lib/access";

// Reads the session (headers), so it must never be prerendered at build time.
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const session = await requireRole(MANAGER_ROLES);
    const body = parseOrThrow(createTeenSchema, await req.json());
    assertBaseAccess(session, body.baseId);

    const { name, gender, dateOfBirth, baseId, rank, groupId, squadIds = [] } = body;

    await assertGroupsInBase(groupId ? [groupId] : [], baseId, "groupId");
    await assertGroupsInBase(squadIds, baseId, "squadIds");
    await assertHouseholdInBase(body.householdId, baseId);

    const teen = await prisma.teen.create({
      data: {
        name,
        gender,
        baseId,
        rank,
        dateOfBirth,
        groupId,
        phone: body.phone,
        address: body.address,
        school: body.school,
        guardianName: body.guardianName,
        guardianPhone: body.guardianPhone,
        dateJoined: body.dateJoined ?? new Date(),
        status: body.status,
        householdId: body.householdId,
        squadMemberships: {
          create: squadIds.map((id: string) => ({
            group: { connect: { id } },
          })),
        },
      },
    });

    return NextResponse.json(teen);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function GET(req: Request) {
  try {
    const session = await requireSession();

    const { searchParams } = new URL(req.url);
    const pageParam = parseInt(searchParams.get("page") ?? "1");
    const limitParam = parseInt(searchParams.get("limit") ?? "10");
    const page = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1;
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 100) : 10;
    const search = searchParams.get("search")?.toLowerCase() ?? "";
    // Cross-base read rule (lib/access.ts): restricted callers are pinned to their own base.
    const scope = await readScope(session);
    const baseId = listBaseId(scope, searchParams.get("baseId"));
    const rank = searchParams.get("rank");
    const statusParam = searchParams.get("status");
    const STATUSES = ["ACTIVE", "INACTIVE", "LEFT", "GRADUATED"] as const;
    // Default list = "on the roster" (lib/teens.ts onRosterWhere: not LEFT/GRADUATED, INACTIVE
    // included) — the same definition the dashboard "Lieutenants" count uses (S19).
    // ?status=… filters explicitly (graduands also have their own page).
    const explicitStatus = STATUSES.find((s) => s === statusParam);
    const status = explicitStatus ?? onRosterWhere.status;
    const includeArchived = allowArchived(scope, searchParams.get("includeArchived"));

    const skip = (page - 1) * limit;

    const where = {
      rank: (rank === "LIEUTENANT" || rank === "CAPTAIN" ? rank : undefined) as "LIEUTENANT" | "CAPTAIN" | undefined,
      baseId,
      status,
      name: {
        contains: search,
        mode: "insensitive" as const,
      },
      ...notDeleted(includeArchived),
      ...teenReadWhere(scope),
    };

    const [data, total] = await Promise.all([
      prisma.teen.findMany({
        where,
        include: { base: true },
        skip,
        take: limit,
        orderBy: { name: "asc" },
      }),
      prisma.teen.count({ where }),
    ]);

    return NextResponse.json({ data, total });
  } catch (error) {
    return handleApiError(error);
  }
}
