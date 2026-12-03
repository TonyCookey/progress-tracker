import { NextResponse } from "next/server";
import { requireSession, handleApiError } from "@/lib/auth";
import { readScope, analyticsBaseId, leaderFilter } from "@/lib/access";
import { getAttendanceTrend, attendanceByTypeFromPoints } from "@/lib/analytics";
import { attendanceQuerySchema, resolveDateRange } from "@/lib/validation/analytics";
import { parseOrThrow } from "@/lib/validation/parse";

// Reads the session (headers), so it must never be prerendered at build time.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const session = await requireSession();
    const { searchParams } = new URL(req.url);
    const query = parseOrThrow(attendanceQuerySchema, Object.fromEntries(searchParams));

    // Cross-base read rule (lib/access.ts); missing baseId → own base for non-SUPERADMIN.
    const scope = await readScope(session);
    const baseId = analyticsBaseId(scope, query.baseId);

    const { from, to } = resolveDateRange(query);
    const groups = { platoonIds: query.platoonIds, squadIds: query.squadIds, ...leaderFilter(scope) };
    const result = await getAttendanceTrend({ baseId, activityType: query.activityType, from, to, ...groups });

    // byType is a full breakdown across all activity types for the period, so it's
    // only meaningful (and only computed) when the caller isn't already filtered to one.
    if (!query.activityType) {
      const byType = attendanceByTypeFromPoints(result.points);
      return NextResponse.json({ ...result, byType });
    }
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
