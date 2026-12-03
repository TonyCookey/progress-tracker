import { NextResponse } from "next/server";
import { requireSession, handleApiError } from "@/lib/auth";
import { readScope, analyticsBaseId } from "@/lib/access";
import { getGroupBreakdown, getTeachingRateComparison } from "@/lib/analytics";
import { groupsQuerySchema, inclusiveEnd } from "@/lib/validation/analytics";
import { parseOrThrow } from "@/lib/validation/parse";

// Reads the session (headers), so it must never be prerendered at build time.
export const dynamic = "force-dynamic";

// Attendance-by-platoon needs a bounded window (it joins participation rows in JS);
// default to the last 3 months rather than year-to-date if the caller omits from/to.
function resolveGroupsRange(input: { from?: Date; to?: Date }) {
  const to = input.to ? inclusiveEnd(input.to) : new Date();
  const from = input.from ?? new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth() - 3, to.getUTCDate()));
  return { from, to };
}

export async function GET(req: Request) {
  try {
    const session = await requireSession();
    const { searchParams } = new URL(req.url);
    const query = parseOrThrow(groupsQuerySchema, Object.fromEntries(searchParams));

    // Cross-base read rule (lib/access.ts); missing baseId → own base for non-SUPERADMIN.
    const scope = await readScope(session);
    const baseId = analyticsBaseId(scope, query.baseId);

    const { from, to } = resolveGroupsRange(query);
    const [result, teachingRates] = await Promise.all([
      getGroupBreakdown({ baseId, from, to }),
      getTeachingRateComparison({ baseId, from, to }),
    ]);
    // Leaders: their own groups and their own teaching rate only.
    const own = scope.groupIds;
    if (own) {
      const mine = <T extends { groupId: string }>(rows: T[]) => rows.filter((r) => own.includes(r.groupId));
      return NextResponse.json({
        platoons: mine(result.platoons),
        squads: mine(result.squads),
        attendanceByPlatoon: mine(result.attendanceByPlatoon),
        teachingRates: teachingRates.filter((t) => t.userId === session.user.id),
      });
    }
    return NextResponse.json({ ...result, teachingRates });
  } catch (error) {
    return handleApiError(error);
  }
}
