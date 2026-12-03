import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole, assertBaseAccess, handleApiError } from "@/lib/auth";
import { MANAGER_ROLES } from "@/lib/roles";

// Reads the session (headers), so it must never be prerendered at build time.
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await requireRole(MANAGER_ROLES);

    const report = await prisma.monthlyReport.findUnique({
      where: { id: params.id },
      include: { base: true },
    });

    if (!report) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 });
    }
    assertBaseAccess(session, report.baseId);

    return NextResponse.json(report);
  } catch (error) {
    return handleApiError(error);
  }
}
