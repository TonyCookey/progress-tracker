import { NextResponse } from "next/server";
import { requireSession, handleApiError } from "@/lib/auth";
import { readScope, analyticsBaseId } from "@/lib/access";
import { getAttendanceDropoff } from "@/lib/analytics";
import { dropoffQuerySchema, inclusiveEnd } from "@/lib/validation/analytics";
import { parseOrThrow } from "@/lib/validation/parse";

// Reads the session (headers), so it must never be prerendered at build time.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const session = await requireSession();
    const { searchParams } = new URL(req.url);
    const query = parseOrThrow(dropoffQuerySchema, Object.fromEntries(searchParams));

    // Cross-base read rule (lib/access.ts); missing baseId → own base for non-SUPERADMIN.
    const baseId = analyticsBaseId(await readScope(session), query.baseId);

    const result = await getAttendanceDropoff({
      baseId,
      activityType: query.activityType,
      periodStart: query.periodStart,
      periodEnd: inclusiveEnd(query.periodEnd),
      platoonIds: query.platoonIds,
      squadIds: query.squadIds,
    });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
