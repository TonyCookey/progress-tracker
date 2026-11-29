import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/auth";
import type { OfferingBody } from "@/lib/validation/offering";

// ---------------------------------------------------------------------------
// S17: Offering ↔ Activity link. One place that turns a create/update body into the
// row to write, so POST and PUT apply the same rules:
//   - An offering may link to one activity; an activity may have several offerings
//     (e.g. Cash + Transfer). Month-start batched transfers stay unlinked.
//   - The linked activity must be in the SAME base as the offering: base offering ↔ an
//     activity of that base, cross-base offering ↔ cross-base activity. Anything else is
//     a 400 with a field error on `activityId`.
//   - When linked, `service`, `date` and the base default from the activity (the body
//     may still override service/date, e.g. a transfer counted a day late).
// Write permission (assertBaseAccess) stays in the routes.
// ---------------------------------------------------------------------------

/** The base an offering/activity belongs to for linking: null = cross-base / no base. */
const linkBase = (r: { baseId: string | null; isCrossBase: boolean }) => (r.isCrossBase ? null : r.baseId);

export type ResolvedOffering = {
  service: string;
  amount: number;
  date: Date;
  notes: string | null | undefined;
  type: string | null | undefined;
  baseId: string | null;
  isCrossBase: boolean;
  activityId: string | null;
};

export async function resolveOfferingWrite(
  body: OfferingBody,
  existing?: { activityId: string | null; service: string; date: Date },
): Promise<ResolvedOffering> {
  // Which activity: explicit in the body, or (PUT with activityId omitted) the current link.
  const keepExisting = body.activityId === undefined && !!existing;
  const activityId = keepExisting ? existing!.activityId : body.activityId || null;

  const activity = activityId
    ? await prisma.activity.findFirst({
        // A brand-new link must be to a live activity; an unchanged existing link is kept
        // even if that activity has since been archived.
        where: { id: activityId, ...(keepExisting ? {} : { deletedAt: null }) },
        select: { id: true, name: true, date: true, baseId: true, isCrossBase: true },
      })
    : null;
  if (activityId && !activity) throw new ApiError(400, "Invalid activity", { activityId: ["Activity not found"] });

  // Base: explicit in the body, else from the linked activity.
  const baseGiven = body.baseId !== undefined || body.isCrossBase !== undefined;
  let isCrossBase: boolean;
  let baseId: string | null;
  if (baseGiven) {
    isCrossBase = body.baseId === "cross-base" ? true : (body.isCrossBase ?? false);
    baseId = isCrossBase ? null : body.baseId || null;
  } else if (activity) {
    isCrossBase = activity.baseId == null || activity.isCrossBase;
    baseId = linkBase(activity);
  } else {
    isCrossBase = false;
    baseId = null;
  }

  if (activity && linkBase(activity) !== (isCrossBase ? null : baseId)) {
    const msg = linkBase(activity)
      ? "This activity belongs to a different base than the offering"
      : "A cross-base activity can only be linked to a cross-base offering";
    throw new ApiError(400, "Activity belongs to a different base", { activityId: [msg] });
  }

  const service = body.service || activity?.name || (keepExisting ? existing!.service : "");
  const date = body.date instanceof Date ? body.date : (activity?.date ?? (keepExisting ? existing!.date : null));
  const fieldErrors: Record<string, string[]> = {};
  if (!service) fieldErrors.service = ["Service is required"];
  if (!date) fieldErrors.date = ["Date is required"];
  if (Object.keys(fieldErrors).length) throw new ApiError(400, "Invalid request body", fieldErrors);

  return {
    service,
    amount: body.amount,
    date: date!,
    notes: body.notes,
    type: body.type,
    baseId,
    isCrossBase,
    activityId: activity?.id ?? null,
  };
}

/** Fields of the linked activity returned with offerings (list/detail). */
export const offeringActivitySelect = { select: { id: true, name: true, date: true, type: true, baseId: true, isCrossBase: true } } as const;
