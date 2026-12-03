import { NextResponse } from "next/server";
import { requireRole, handleApiError } from "@/lib/auth";
import { MANAGER_ROLES } from "@/lib/roles";
import { readScope, analyticsBaseId } from "@/lib/access";
import { getNewConvertFunnel } from "@/lib/analytics";
import { dateRangeSchema, resolveDateRange } from "@/lib/validation/analytics";
import { parseOrThrow } from "@/lib/validation/parse";

// Reads the session (headers), so it must never be prerendered at build time.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const session = await requireRole(MANAGER_ROLES);
    const { searchParams } = new URL(req.url);
    const query = parseOrThrow(dateRangeSchema, Object.fromEntries(searchParams));

    // Cross-base read rule (lib/access.ts); missing baseId → own base for non-SUPERADMIN.
    const baseId = analyticsBaseId(await readScope(session), query.baseId);

    const { from, to } = resolveDateRange(query);
    const result = await getNewConvertFunnel({ baseId, from, to });
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
