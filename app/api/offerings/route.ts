import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole, assertBaseAccess, handleApiError, ApiError } from "@/lib/auth";
import { MANAGER_ROLES } from "@/lib/roles";
import { createOfferingSchema } from "@/lib/validation/offering";
import { parseOrThrow } from "@/lib/validation/parse";
import { notDeleted } from "@/lib/softDelete";
import { readScope, listBaseId, allowArchived } from "@/lib/access";
import { resolveOfferingWrite, offeringActivitySelect } from "@/lib/offerings";

// Reads the session (headers), so it must never be prerendered at build time.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const session = await requireRole(MANAGER_ROLES);

    const { searchParams } = new URL(req.url);
    const pageParam = parseInt(searchParams.get("page") ?? "1");
    const limitParam = parseInt(searchParams.get("limit") ?? "10");
    const page = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1;
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 100) : 10;
    const search = searchParams.get("search")?.toLowerCase() ?? "";
    // "" = all bases, "cross-base" = offerings not tied to a base. Restricted callers are
    // pinned to their own base (lib/access.ts).
    const scope = await readScope(session);
    const baseId = listBaseId(scope, searchParams.get("baseId"));
    const type = searchParams.get("type") || undefined;
    const parseDay = (v: string | null) => {
      if (!v) return null;
      const d = new Date(v);
      if (Number.isNaN(d.getTime())) throw new ApiError(400, `Invalid date: ${v}`);
      return d;
    };
    const from = parseDay(searchParams.get("from"));
    const to = parseDay(searchParams.get("to"));
    const dateFilter =
      from || to
        ? { date: { ...(from ? { gte: from } : {}), ...(to ? { lt: new Date(to.getTime() + 24 * 60 * 60 * 1000) } : {}) } }
        : {};
    const includeArchived = allowArchived(scope, searchParams.get("includeArchived"));
    // S17: ?activityId= lists one activity's offerings (base scope above still applies).
    const activityId = searchParams.get("activityId") || undefined;

    const skip = (page - 1) * limit;

    const where = {
      service: {
        contains: search,
        mode: "insensitive" as const,
      },
      baseId: baseId === "cross-base" ? null : baseId ? baseId : undefined,
      type,
      activityId,
      ...dateFilter,
      ...notDeleted(includeArchived),
    };

    const [offerings, total, sum] = await Promise.all([
      prisma.offering.findMany({
        where,
        include: { base: true, activity: offeringActivitySelect },
        skip,
        take: limit,
        orderBy: { date: "desc" },
      }),
      prisma.offering.count({ where }),
      prisma.offering.aggregate({ where, _sum: { amount: true } }),
    ]);
    return NextResponse.json({ offerings, total, totalAmount: Number(sum._sum.amount ?? 0) });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireRole(MANAGER_ROLES);
    const body = parseOrThrow(createOfferingSchema, await req.json());

    // Defaults service/date/base from a linked activity and checks it is in the same base.
    const data = await resolveOfferingWrite(body);

    assertBaseAccess(session, data.isCrossBase ? null : data.baseId);

    const offering = await prisma.offering.create({ data });

    return NextResponse.json(offering);
  } catch (error) {
    return handleApiError(error);
  }
}
