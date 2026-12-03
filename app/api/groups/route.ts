import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { GroupType } from "@prisma/client";
import { getGroups } from "@/lib/groups";
import { requireRole, requireSession, assertBaseAccess, handleApiError } from "@/lib/auth";
import { MANAGER_ROLES } from "@/lib/roles";
import { createGroupSchema } from "@/lib/validation/group";
import { parseOrThrow } from "@/lib/validation/parse";
import { assertUsersInBase } from "@/lib/validateBaseRefs";
import { readScope, allowArchived } from "@/lib/access";

// Reads the session (headers), so it must never be prerendered at build time.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const session = await requireSession();
    const scope = await readScope(session);

    const url = new URL(req.url);
    const type: GroupType = url.searchParams.get("type") as GroupType;
    const includeArchived = allowArchived(scope, url.searchParams.get("includeArchived"));

    const groups = await getGroups(type, scope, includeArchived);
    return NextResponse.json(groups);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireRole(MANAGER_ROLES);
    const { name, description, baseId, type, leaderId, supportIds } = parseOrThrow(createGroupSchema, await req.json());
    assertBaseAccess(session, baseId);

    await assertUsersInBase([leaderId], baseId, "leaderId");
    await assertUsersInBase(supportIds ?? [], baseId, "supportIds");

    const group = await prisma.group.create({
      data: {
        name,
        description: description ?? undefined,
        type,
        baseId,
        leaderId,
        support: {
          create: (supportIds ?? []).map((userId: string) => ({
            user: { connect: { id: userId } },
          })),
        },
      },
    });

    return NextResponse.json(group);
  } catch (error) {
    return handleApiError(error);
  }
}
