import { z } from "zod";

const blankToNull = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => v || null);

const contactSchema = z.object({
  name: z.string().trim().min(1, "Every contact needs a name").max(120),
  relationship: blankToNull(40),
  phone: blankToNull(40),
  isPrimary: z.boolean().optional().default(false),
});

const householdBaseFields = {
  name: z.string().trim().min(1, "Name is required"),
  address: z.string().optional().nullable(),
  // Omitted = leave existing contacts alone; a list replaces them all.
  contacts: z.array(contactSchema).max(10, "A household can have up to 10 contacts").optional(),
  baseId: z.string().min(1).optional().nullable(),
};

export const createHouseholdSchema = z.object(householdBaseFields);

export const updateHouseholdSchema = z.object(householdBaseFields);

export type HouseholdContactInput = z.infer<typeof contactSchema>;
