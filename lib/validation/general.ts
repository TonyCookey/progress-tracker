import { z } from "zod";
import { ROLES } from "@/lib/roles";
import { optionalDate } from "./parse";

export const updateGeneralSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  username: z.string().trim().min(1, "Username is required"),
  email: z.string().trim().toLowerCase().email("Invalid email"),
  dateOfBirth: optionalDate(),
  anniversaryDate: optionalDate(),
  gender: z.string().optional().nullable(),
  role: z.enum(ROLES),
  baseId: z.string().min(1, "Base is required"),
});

export const toggleActiveSchema = z.object({
  active: z.boolean(),
});
