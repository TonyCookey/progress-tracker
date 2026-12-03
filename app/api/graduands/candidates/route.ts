import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole, handleApiError } from "@/lib/auth";
import { MANAGER_ROLES } from "@/lib/roles";
import { onRosterWhere } from "@/lib/teens";
import { readScope, listBaseId } from "@/lib/access";

export const dynamic = "force-dynamic";

// GET ?baseId= -> everyone still on the roster, oldest first, for the graduation picker.
export async function GET(req: Request) {
  try {
    const session = await requireRole(MANAGER_ROLES);
    const baseId = listBaseId(await readScope(session), new URL(req.url).searchParams.get("baseId"));

    const teens = await prisma.teen.findMany({
      where: { ...onRosterWhere, baseId },
      select: { id: true, name: true, dateOfBirth: true, base: { select: { name: true } }, platoon: { select: { name: true } } },
      orderBy: [{ dateOfBirth: { sort: "asc", nulls: "last" } }, { name: "asc" }],
      take: 1000,
    });
    return NextResponse.json({ data: teens });
  } catch (error) {
    return handleApiError(error);
  }
}
