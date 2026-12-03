import { NextResponse } from "next/server";
import { requireSession, handleApiError } from "@/lib/auth";
import { readScope, analyticsBaseId, leaderFilter } from "@/lib/access";
import { getTeenDemographics } from "@/lib/analytics";
import { parseOrThrow } from "@/lib/validation/parse";
import { dateRangeSchema } from "@/lib/validation/analytics";

// Reads the session (headers), so it must never be prerendered at build time.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const session = await requireSession();
    const { searchParams } = new URL(req.url);
    const query = parseOrThrow(dateRangeSchema, Object.fromEntries(searchParams));

    // Cross-base read rule (lib/access.ts); missing baseId → own base for non-SUPERADMIN.
    const scope = await readScope(session);
    const baseId = analyticsBaseId(scope, query.baseId);

    const result = await getTeenDemographics({ baseId, platoonIds: query.platoonIds, squadIds: query.squadIds, ...leaderFilter(scope) });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
