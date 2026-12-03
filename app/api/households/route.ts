import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { contactData, contactOrder, getHouseholds } from "@/lib/households";
import { requireRole, requireSession, assertBaseAccess, handleApiError } from "@/lib/auth";
import { MANAGER_ROLES } from "@/lib/roles";
import { createHouseholdSchema } from "@/lib/validation/household";
import { parseOrThrow } from "@/lib/validation/parse";
import { readScope, allowArchived } from "@/lib/access";

// Reads the session (headers), so it must never be prerendered at build time.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const session = await requireSession();
    const scope = await readScope(session);
    const { searchParams } = new URL(req.url);
    const includeArchived = allowArchived(scope, searchParams.get("includeArchived"));

    const households = await getHouseholds(scope, includeArchived);
    return NextResponse.json(households);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireRole(MANAGER_ROLES);
    const data = parseOrThrow(createHouseholdSchema, await req.json());
    assertBaseAccess(session, data.baseId);

    const { rows, mirror } = contactData(data.contacts ?? []);
    const household = await prisma.household.create({
      data: {
        name: data.name,
        address: data.address ?? undefined,
        ...mirror,
        contacts: { create: rows },
        baseId: data.baseId ?? undefined,
      },
      include: { contacts: { orderBy: contactOrder } },
    });

    return NextResponse.json(household);
  } catch (error) {
    return handleApiError(error);
  }
}
