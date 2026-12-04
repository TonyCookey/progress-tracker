-- Additive: other income lines (tithes, seeds...). "income" stays the full total.
ALTER TABLE "MonthlyReport" ADD COLUMN "incomeItems" JSONB;
