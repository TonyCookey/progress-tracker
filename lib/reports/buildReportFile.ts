import type { Base, MonthlyReport } from "@prisma/client";
import { buildMonthlyReportPptx, writePptx } from "@/lib/reports/generatePptx";
import { buildLegacyReportPptx } from "@/lib/reports/legacyPptx";
import { isRichText, richTextToPlain } from "@/lib/richText";
import { splitIncome, type MoneyItem } from "@/lib/reports/income";
import type { MonthlyReportData } from "@/lib/reports/monthly";

export const PPTX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.presentationml.presentation";

export function isR2Configured() {
  return !!(process.env.R2_ENDPOINT && process.env.R2_ACCESS_KEY && process.env.R2_SECRET_KEY && process.env.R2_BUCKET);
}

export function reportFileName(base: Pick<Base, "name" | "label">, month: number, year: number) {
  return `${(base.label ?? base.name).replace(/\s+/g, "-")}-${year}-${String(month).padStart(2, "0")}.pptx`;
}

// "-v2": regenerating a month first made in the old layout never overwrites that archived file.
export function reportFileKey(baseId: string, month: number, year: number) {
  return `reports/monthly/${baseId}/${year}-${String(month).padStart(2, "0")}-v2.pptx`;
}

// One place that turns a saved report (narrative + finances) and its auto figures into
// a .pptx buffer - used both when generating and when re-downloading a past report.
export async function buildReportBuffer({
  base,
  month,
  year,
  auto,
  draft,
}: {
  base: Pick<Base, "name" | "label">;
  month: number;
  year: number;
  auto: MonthlyReportData;
  draft: MonthlyReport | null;
}): Promise<Buffer> {
  const incomeItems = (draft?.incomeItems as MoneyItem[] | null) ?? [];
  const shared = {
    baseLabel: base.label ?? base.name,
    baseName: base.name,
    month,
    year,
    auto,
    openingBalance: Number(draft?.openingBalance ?? 0),
    income: splitIncome(draft?.income == null ? null : Number(draft.income), incomeItems, auto.offeringsTotal.total).total,
    incomeItems,
    expenseItems: (draft?.expenseItems as { description: string; amount: number }[] | null) ?? [],
    theme: draft?.theme ?? "",
    sundayTeaching: draft?.sundayTeaching ?? "",
    victories: (draft?.victories as string[] | null) ?? [],
    challenges: (draft?.challenges as string[] | null) ?? [],
    plans: (draft?.plans as string[] | null) ?? [],
    updateOnTeens: draft?.updateOnTeens ?? "",
  };
  const plain = (v: string) => (isRichText(v) ? richTextToPlain(v) : v);
  const pptx =
    auto.version === 2
      ? buildMonthlyReportPptx(shared)
      : // Generated before the redesign: rebuild it as it was sent.
        buildLegacyReportPptx({
          ...shared,
          sundayTeaching: plain(shared.sundayTeaching),
          updateOnTeens: plain(shared.updateOnTeens),
          executiveSummary: draft?.executiveSummary ?? "",
          issues: draft?.issues ?? "",
          alternativeChurches: draft?.alternativeChurches ?? "",
          description: draft?.description ?? "",
        });
  return writePptx(pptx);
}
