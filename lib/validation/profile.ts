import { z } from "zod";
import { optionalDate } from "./parse";

const pastDate = (label: string) => optionalDate().refine((d) => !d || d <= new Date(), `${label} can't be in the future`);

// Deliberately no role or baseId: people never change their own (unknown keys are stripped).
export const updateProfileSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  username: z.string().trim().min(1, "Username is required").max(60),
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  gender: z
    .enum(["Male", "Female", ""])
    .optional()
    .nullable()
    .transform((v) => v || null),
  dateOfBirth: pastDate("Date of birth"),
  anniversaryDate: pastDate("Anniversary"),
  /** Required only when the email changes, since the email is the sign-in. */
  currentPassword: z.string().optional(),
});
