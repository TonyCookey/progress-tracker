import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole, assertBaseAccess, handleApiError } from "@/lib/auth";
import { MANAGER_ROLES } from "@/lib/roles";
import { updateOfferingSchema } from "@/lib/validation/offering";
import { parseOrThrow } from "@/lib/validation/parse";
import { notDeleted } from "@/lib/softDelete";
import { readScope, assertBaseRead, allowArchived } from "@/lib/access";
import { resolveOfferingWrite, offeringActivitySelect } from "@/lib/offerings";

// Reads the session (headers), so it must never be prerendered at build time.
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await requireRole(MANAGER_ROLES);
    const scope = await readScope(session);
    const { searchParams } = new URL(req.url);
    const includeArchived = allowArchived(scope, searchParams.get("includeArchived"));

    const offering = await prisma.offering.findFirst({
      where: { id: params.id, ...notDeleted(includeArchived) },
      include: { base: true, activity: offeringActivitySelect },
    });

    if (!offering) return NextResponse.json({ error: "Offering not found" }, { status: 404 });
    assertBaseRead(scope, offering.isCrossBase ? null : offering.baseId, { allowNullBase: true });

    return NextResponse.json(offering);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await requireRole(MANAGER_ROLES);
    const body = parseOrThrow(updateOfferingSchema, await req.json());

    const existingOffering = await prisma.offering.findUnique({ where: { id: params.id } });
    if (!existingOffering) return NextResponse.json({ error: "Offering not found" }, { status: 404 });

    assertBaseAccess(session, existingOffering.baseId);

    // activityId omitted = keep the current link (re-checked against the new base);
    // null/"" = unlink. Same-base rule + defaults live in lib/offerings.ts.
    const data = await resolveOfferingWrite(body, existingOffering);
    assertBaseAccess(session, data.isCrossBase ? null : data.baseId);

    const updatedOffering = await prisma.offering.update({
      where: { id: params.id },
      data,
    });

    return NextResponse.json(updatedOffering);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await requireRole(["SUPERADMIN"]);

    const offering = await prisma.offering.findUnique({ where: { id: params.id } });
    if (!offering) return NextResponse.json({ error: "Offering not found" }, { status: 404 });

    assertBaseAccess(session, offering.isCrossBase ? null : offering.baseId);

    await prisma.offering.update({
      where: { id: params.id },
      data: { deletedAt: new Date() },
    });

    return NextResponse.json({ message: "Offering deleted" });
  } catch (error) {
    return handleApiError(error);
  }
}
