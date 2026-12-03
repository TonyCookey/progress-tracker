import { prisma } from "@/lib/prisma";
import { notDeleted } from "@/lib/softDelete";
import { memberAtWhere } from "@/lib/teens";

export type MonthlyReportData = {
  baseId: string;
  month: number;
  year: number;
  membership: number;
  sundayAttendance: { activityId: string; date: string; count: number }[];
  offeringsTotal: { cash: number; online: number; total: number };
  newConverts: { count: number; list: { id: string; name: string; date: string }[] };
  /** 2 = redesigned report (Dec 2026). Snapshots without it belong to the old layout. */
  version?: 2;
  firstTimers?: number;
  attendance?: AttendanceSummary;
};

export type AttendanceSummary = {
  /** Teens marked present per Sunday; Sundays whose register was never taken are left out. */
  sundays: { date: string; count: number }[];
  average: number | null;
  /** Average per month for the six months ending with this one; null = nothing recorded. */
  trend: { month: number; year: number; average: number | null }[];
};

const mean = (values: number[]) => (values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null);

/** Distinct teens present per day, so two services on one Sunday don't count anyone twice. */
export function presentPerDay(activities: { date: Date; teenParticipation: { teenId: string }[] }[]) {
  const days = new Map<string, Set<string>>();
  for (const a of activities) {
    if (!a.teenParticipation.length) continue;
    const day = a.date.toISOString().slice(0, 10);
    const set = days.get(day) ?? new Set<string>();
    a.teenParticipation.forEach((p) => set.add(p.teenId));
    days.set(day, set);
  }
  return Array.from(days, ([date, teens]) => ({ date, count: teens.size })).sort((a, b) => a.date.localeCompare(b.date));
}

export function summariseAttendance(days: { date: string; count: number }[], month: number, year: number): AttendanceSummary {
  const inMonth = (m: number, y: number) => days.filter((d) => d.date.startsWith(`${y}-${String(m).padStart(2, "0")}-`));
  const trend = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(year, month - 1 - (5 - i), 1));
    const m = d.getUTCMonth() + 1;
    const y = d.getUTCFullYear();
    return { month: m, year: y, average: mean(inMonth(m, y).map((s) => s.count)) };
  });
  const sundays = inMonth(month, year);
  return { sundays, average: mean(sundays.map((s) => s.count)), trend };
}


/**
 * Auto-computed (app-owned) figures for a base's monthly report. Official report
 * income/opening/closing figures are entered separately from the bank statement
 * (see MonthlyReport.income/openingBalance/expenseItems) - this only aggregates
 * what the app itself records.
 */
export async function getMonthlyReport({ baseId, month, year }: { baseId: string; month: number; year: number }): Promise<MonthlyReportData> {
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 1));

  const trendStart = new Date(Date.UTC(year, month - 6, 1));

  const [membership, trendActivities, offerings, newConverts, firstTimers] = await Promise.all([
    // "Estimated membership" = active teens AS OF THE MONTH END (S19), so regenerating
    // October in December gives the same figure: joined before the end, not deleted, not
    // graduated/left before the end. INACTIVE has no history, so a teen INACTIVE today is
    // excluded from every month (accepted approximation — see memberAtWhere).
    prisma.teen.count({
      where: { baseId, ...memberAtWhere(end) },
    }),
    prisma.activity.findMany({
      where: {
        baseId,
        type: "Sunday Service",
        date: { gte: trendStart, lt: end },
        ...notDeleted(false),
      },
      include: {
        teenParticipation: { where: { attended: true }, select: { teenId: true } },
      },
      orderBy: { date: "asc" },
    }),
    // Cross-base offerings (baseId null) aren't attributed to a single base's report.
    prisma.offering.findMany({
      where: { baseId, date: { gte: start, lt: end }, ...notDeleted(false) },
    }),
    prisma.newConvert.findMany({
      where: { baseId, date: { gte: start, lt: end }, ...notDeleted(false) },
      orderBy: { date: "asc" },
    }),
    prisma.firstTimer.count({ where: { baseId, visitDate: { gte: start, lt: end }, ...notDeleted(false) } }),
  ]);
  const sundayActivities = trendActivities.filter((a) => a.date >= start);

  const sundayAttendance = sundayActivities.map((activity) => ({
    activityId: activity.id,
    date: activity.date.toISOString(),
    count: activity.teenParticipation.length,
  }));

  const cash = offerings.filter((o) => o.type === "Cash").reduce((sum, o) => sum + Number(o.amount), 0);
  const online = offerings.filter((o) => o.type === "Online").reduce((sum, o) => sum + Number(o.amount), 0);
  const total = offerings.reduce((sum, o) => sum + Number(o.amount), 0);

  return {
    version: 2,
    firstTimers,
    attendance: summariseAttendance(presentPerDay(trendActivities), month, year),
    baseId,
    month,
    year,
    membership,
    sundayAttendance,
    offeringsTotal: { cash, online, total },
    newConverts: {
      count: newConverts.length,
      list: newConverts.map((nc) => ({ id: nc.id, name: nc.name, date: nc.date.toISOString() })),
    },
  };
}
