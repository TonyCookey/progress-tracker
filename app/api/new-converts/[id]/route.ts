import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole, assertBaseAccess, handleApiError } from "@/lib/auth";
import { MANAGER_ROLES } from "@/lib/roles";
import { updateNewConvertSchema } from "@/lib/validation/newConvert";
import { parseOrThrow } from "@/lib/validation/parse";
import { notDeleted } from "@/lib/softDelete";
import { readScope, assertBaseRead, allowArchived } from "@/lib/access";

// Reads the session (headers), so it must never be prerendered at build time.
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await requireRole(MANAGER_ROLES);
    const scope = await readScope(session);
    const { searchParams } = new URL(req.url);
    const includeArchived = allowArchived(scope, searchParams.get("includeArchived"));

    const newConvert = await prisma.newConvert.findFirst({
      where: { id: params.id, ...notDeleted(includeArchived) },
      include: { base: true },
    });

    if (!newConvert) {
      return NextResponse.json({ error: "New convert not found" }, { status: 404 });
    }
    assertBaseRead(scope, newConvert.isCrossBase ? null : newConvert.baseId, { allowNullBase: true });

    return NextResponse.json(newConvert);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await requireRole(MANAGER_ROLES);
    const data = parseOrThrow(updateNewConvertSchema, await req.json());

    const existing = await prisma.newConvert.findUnique({ where: { id: params.id } });
    if (!existing) {
      return NextResponse.json({ error: "New convert not found" }, { status: 404 });
    }

    // The edit form has no isCrossBase control, so a missing field on the request
    // must preserve the record's existing value rather than silently reset it to false.
    const isCrossBase = data.isCrossBase ?? existing.isCrossBase;
    const baseId = isCrossBase ? null : (data.baseId ?? existing.baseId);
    assertBaseAccess(session, existing.isCrossBase ? null : existing.baseId);
    assertBaseAccess(session, isCrossBase ? null : baseId);

    const updated = await prisma.newConvert.update({
      where: { id: params.id },
      data: {
        name: data.name,
        gender: data.gender,
        phone: data.phone,
        dateOfBirth: data.dateOfBirth,
        baseId,
        isCrossBase,
        date: data.date,
        activityId: data.activityId,
        invitedBy: data.invitedBy,
        followedUp: data.followedUp,
        // Once linked to a lieutenant it stays true.
        becameTeen: existing.teenId ? true : data.becameTeen,
        teenId: data.teenId,
        notes: data.notes,
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  try {
    await requireRole(["SUPERADMIN"]);

    await prisma.newConvert.update({
      where: { id: params.id },
      data: { deletedAt: new Date() },
    });

    return NextResponse.json({ message: "New convert deleted" });
  } catch (error) {
    return handleApiError(error);
  }
}
