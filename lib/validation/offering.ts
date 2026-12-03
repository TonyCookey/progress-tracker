import { z } from "zod";

// S17: an offering may be linked to the activity it was given at (`activityId`). When it
// is, `service` and `date` may be omitted - the route defaults them (and the base) from
// the activity, so recording from an activity needs no retyping.
const offeringFields = z.object({
  service: z.string().trim().optional().nullable(),
  amount: z.coerce.number().positive("Amount must be greater than 0"),
  date: z.union([z.literal(""), z.coerce.date()]).optional().nullable(),
  notes: z.string().optional().nullable(),
  type: z.string().optional().nullable(),
  baseId: z.string().nullable().optional(),
  isCrossBase: z.boolean().optional(),
  // "" / null = not linked (on PUT: unlink); undefined on PUT = keep the current link.
  activityId: z.string().nullable().optional(),
});

function requireServiceAndDateUnlessLinked(body: z.infer<typeof offeringFields>, ctx: z.RefinementCtx) {
  if (body.activityId) return;
  if (!body.service) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["service"], message: "Service is required" });
  if (!(body.date instanceof Date)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["date"], message: "Date is required" });
}

export const createOfferingSchema = offeringFields.superRefine(requireServiceAndDateUnlessLinked);

// PUT keeps an existing link when `activityId` is omitted, so service/date are only
// required when the body explicitly unlinks (or never had a link - checked in the route).
export const updateOfferingSchema = offeringFields;

export type OfferingBody = z.infer<typeof offeringFields>;
