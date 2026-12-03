import { NextResponse } from "next/server";
import { GroupType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getGroups } from "@/lib/groups";
import { requireRole, requireSession, assertBaseAccess, handleApiError } from "@/lib/auth";
import { MANAGER_ROLES } from "@/lib/roles";
import { createGroupSchema } from "@/lib/validation/group";
import { parseOrThrow } from "@/lib/validation/parse";
import { assertUsersInBase } from "@/lib/validateBaseRefs";
import { readScope } from "@/lib/access";

// Reads the session (headers), so it must never be prerendered at build time.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const session = await requireSession();

    const url = new URL(req.url);
    const type: GroupType = url.searchParams.get("type") as GroupType;

    const squads = await getGroups(type, await readScope(session));
    return NextResponse.json(squads);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireRole(MANAGER_ROLES);
    const { name, baseId, type, leaderId } = parseOrThrow(createGroupSchema, await req.json());
    assertBaseAccess(session, baseId);

    await assertUsersInBase([leaderId], baseId, "leaderId");

    const squad = await prisma.group.create({
      data: {
        name,
        type,
        baseId,
        leaderId,
      },
    });

    return NextResponse.json(squad);
  } catch (error) {
    return handleApiError(error);
  }
}
