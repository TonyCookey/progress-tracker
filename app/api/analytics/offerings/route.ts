import { NextResponse } from "next/server";
import { requireRole, handleApiError } from "@/lib/auth";
import { MANAGER_ROLES } from "@/lib/roles";
import { readScope, analyticsBaseId } from "@/lib/access";
import { getOfferingsTrend, getOfferingsTrendByBase, getOfferingsByService, getOfferingsByType, getOfferingPerAttendee, getOfferingsMonthChange } from "@/lib/analytics";
import { offeringsQuerySchema, resolveDateRange } from "@/lib/validation/analytics";
import { parseOrThrow } from "@/lib/validation/parse";

// Reads the session (headers), so it must never be prerendered at build time.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const session = await requireRole(MANAGER_ROLES);
    const { searchParams } = new URL(req.url);
    const query = parseOrThrow(offeringsQuerySchema, Object.fromEntries(searchParams));

    // Cross-base read rule (lib/access.ts); missing baseId → own base for non-SUPERADMIN.
    const baseId = analyticsBaseId(await readScope(session), query.baseId);

    const { from, to } = resolveDateRange(query);

    if (query.by === "service") {
      const byService = await getOfferingsByService({ baseId, from, to });
      return NextResponse.json({ byService });
    }

    if (query.by === "type") {
      const byType = await getOfferingsByType({ baseId, from, to });
      return NextResponse.json({ byType });
    }

    if (query.by === "perAttendee") {
      const perAttendee = await getOfferingPerAttendee({ baseId, from, to });
      return NextResponse.json({ perAttendee });
    }

    if (query.by === "change") {
      const change = await getOfferingsMonthChange({ baseId, from, to });
      return NextResponse.json({ change });
    }

    const trend = await getOfferingsTrend({ baseId, from, to });
    if (query.groupByBase && !baseId) {
      const byBase = await getOfferingsTrendByBase({ from, to });
      return NextResponse.json({ trend, byBase });
    }
    return NextResponse.json({ trend });
  } catch (error) {
    return handleApiError(error);
  }
}
