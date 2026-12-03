import { z } from "zod";
import { optionalId } from "./parse";

export const markParticipationSchema = z.object({
  teenId: z.string().min(1, "teenId is required"),
  attended: z.boolean(),
  notes: z.string().optional().nullable(),
});

export const markTeacherParticipationSchema = z.object({
  userId: z.string().min(1, "userId is required"),
  attended: z.boolean(),
  role: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

export const createActivitySchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  description: z.string().optional().nullable(),
  type: z.string().min(1, "Type is required"),
  date: z.coerce.date(),
  baseId: z.string().min(1).optional().nullable(),
  // Legacy single-platoon field, still accepted; new clients send platoonIds.
  platoonId: optionalId(),
  platoonIds: z.array(z.string()).optional().default([]),
  squadIds: z.array(z.string()).optional().default([]),
  isCrossBase: z.boolean().optional().default(false),
});

// Bulk register save (S16): PUT /api/activities/[id]/participation and
// .../teacher-participation. Max 1000 marks per request.
export const bulkParticipationSchema = z.object({
  marks: z
    .array(z.object({ teenId: z.string().min(1, "teenId is required"), attended: z.boolean() }))
    .min(1, "At least one mark is required")
    .max(1000, "At most 1000 marks per request"),
});

export const bulkTeacherParticipationSchema = z.object({
  marks: z
    .array(z.object({ userId: z.string().min(1, "userId is required"), attended: z.boolean() }))
    .min(1, "At least one mark is required")
    .max(1000, "At most 1000 marks per request"),
});
