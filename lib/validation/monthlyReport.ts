import { z } from "zod";
import { sanitizeRichText } from "@/lib/richText";

const money = z.coerce.number().min(-9_999_999_999).max(9_999_999_999);
const richText = z
  .string()
  .max(20_000, "That text is too long")
  .optional()
  .nullable()
  .transform((v) => (v == null ? v : sanitizeRichText(v)));
const lines = z
  .array(z.string().trim().max(500, "Keep each point under 500 characters"))
  .max(30, "Up to 30 points")
  .optional()
  .default([])
  .transform((v) => v.filter(Boolean));

const period = {
  baseId: z.string().min(1, "Base is required"),
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2000).max(2100),
};

// Fields the redesigned report no longer asks for (executiveSummary, issues, description,
// alternativeChurches) are not accepted, so what older reports hold in them is never touched.
export const saveMonthlyReportSchema = z.object({
  ...period,
  openingBalance: money.optional().nullable(),
  income: money.optional().nullable(),
  expenseItems: z
    .array(z.object({ description: z.string().trim().min(1, "Every expense needs a description").max(120), amount: money.refine((n) => n >= 0, "Expenses can't be negative") }))
    .max(60, "Up to 60 expenses")
    .optional()
    .default([]),
  theme: z.string().trim().max(160, "Keep the theme under 160 characters").optional().nullable(),
  sundayTeaching: richText,
  victories: lines,
  challenges: lines,
  plans: lines,
  updateOnTeens: richText,
});

export const generateMonthlyReportSchema = z.object(period);
