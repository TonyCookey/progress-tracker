"use client";

import { useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import AnalyticsFilterBar, { AnalyticsFilterValue, BaseOption } from "@/components/analytics/AnalyticsFilterBar";
import LineTrendChart from "@/components/charts/LineTrendChart";
import StackedBarChart from "@/components/charts/StackedBarChart";
import BarComparisonChart from "@/components/charts/BarComparisonChart";
import DonutChart from "@/components/charts/DonutChart";
import StatTile from "@/components/charts/StatTile";
import { formatMonthLabel, formatDateUTC } from "@/lib/formatDate";
import { formatMoney } from "@/lib/formatMoney";
import ChartCard from "@/components/charts/ChartCard";

type TrendPoint = { month: string; cash: number; online: number; total: number };
type ByBasePoint = { baseId: string; baseName: string; month: string; cash: number; online: number; total: number };
type ByServicePoint = { service: string; cash: number; online: number; total: number };
type ByTypePoint = { type: string; total: number };
type PerAttendeePoint = { month: string; total: number; linked: number; matchedByDate: number; sundayAttendance: number; perAttendee: number | null };
type ChangeWindow = { from: string; to: string; total: number };
type MonthChange = { current: ChangeWindow; previous: ChangeWindow; partial: boolean; change: number | null };

// "1–29 Nov" (UTC days, as stored) for the change tile.
function windowLabel(w: ChangeWindow) {
  const day = (d: string) => formatDateUTC(d, { day: "numeric" });
  const mon = (d: string) => formatDateUTC(d, { month: "short" });
  return w.from === w.to ? `${day(w.from)} ${mon(w.from)}` : `${day(w.from)}–${day(w.to)} ${mon(w.to)}`;
}

function defaultFilter(baseId: string): AnalyticsFilterValue {
  const now = new Date();
  return {
    baseId,
    from: new Date(Date.UTC(now.getUTCFullYear(), 0, 1)).toISOString().slice(0, 10),
    to: now.toISOString().slice(0, 10),
  };
}

export default function OfferingsAnalytics() {
  const { data: session } = useSession();
  const user = session?.user;
  const isSuperAdmin = user?.role === "SUPERADMIN";

  const [bases, setBases] = useState<BaseOption[]>([]);
  const [filter, setFilter] = useState<AnalyticsFilterValue>(() => defaultFilter(""));
  const [trend, setTrend] = useState<TrendPoint[]>([]);
  const [byBase, setByBase] = useState<ByBasePoint[]>([]);
  const [byService, setByService] = useState<ByServicePoint[]>([]);
  const [byType, setByType] = useState<ByTypePoint[]>([]);
  const [perAttendee, setPerAttendee] = useState<PerAttendeePoint[]>([]);
  const [monthChange, setMonthChange] = useState<MonthChange | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isSuperAdmin) {
      fetch("/api/bases")
        .then((res) => res.json())
        .then(setBases);
    } else if (user?.baseId) {
      setFilter((f) => ({ ...f, baseId: user.baseId! }));
    }
  }, [isSuperAdmin, user?.baseId]);

  useEffect(() => {
    if (!isSuperAdmin && !filter.baseId) return;
    const params = new URLSearchParams({ from: filter.from, to: filter.to });
    if (filter.baseId) params.set("baseId", filter.baseId);
    const groupByBase = isSuperAdmin && !filter.baseId;
    if (groupByBase) params.set("groupByBase", "true");

    const serviceParams = new URLSearchParams(params);
    serviceParams.set("by", "service");
    const typeParams = new URLSearchParams(params);
    typeParams.set("by", "type");
    const perAttendeeParams = new URLSearchParams(params);
    perAttendeeParams.set("by", "perAttendee");
    const changeParams = new URLSearchParams(params);
    changeParams.set("by", "change");

    setLoading(true);
    Promise.all([
      fetch(`/api/analytics/offerings?${params}`).then((r) => r.json()),
      fetch(`/api/analytics/offerings?${serviceParams}`).then((r) => r.json()),
      fetch(`/api/analytics/offerings?${typeParams}`).then((r) => r.json()),
      fetch(`/api/analytics/offerings?${perAttendeeParams}`).then((r) => r.json()),
      fetch(`/api/analytics/offerings?${changeParams}`).then((r) => r.json()),
    ])
      .then(([monthly, service, type, perAttendeeRes, changeRes]) => {
        setTrend(monthly.trend ?? []);
        setByBase(monthly.byBase ?? []);
        setByService(service.byService ?? []);
        setByType(type.byType ?? []);
        setPerAttendee(perAttendeeRes.perAttendee ?? []);
        setMonthChange(changeRes.change ?? null);
      })
      .finally(() => setLoading(false));
  }, [isSuperAdmin, filter.baseId, filter.from, filter.to]);

  // Same day span on both sides (S17, review #15): month to date is compared with the same
  // days of the previous month, a whole month with the whole previous month. Server-side
  // (by=change) because the monthly trend can't be cut by day.
  const monthOverMonth = useMemo(() => {
    if (!monthChange || monthChange.change == null) return null;
    const value = monthChange.change;
    return { value, direction: (value >= 0 ? "up" : "down") as "up" | "down" };
  }, [monthChange]);
  const changeLabel = monthChange?.partial ? "Month to date vs same days last month" : "Change vs previous month";

  const showBaseComparison = isSuperAdmin && !filter.baseId && byBase.length > 0;
  const baseNames = Array.from(new Set(byBase.map((p) => p.baseName))).sort();

  const latestPerAttendee = perAttendee.length ? perAttendee[perAttendee.length - 1] : null;

  const periodTotal = trend.reduce((sum, p) => sum + p.total, 0);
  const last = trend[trend.length - 1];
  const otherByMonth = trend.map((p) => Math.max(0, p.total - p.cash - p.online));
  const hasOther = otherByMonth.some((v) => v > 0);
  const baseTotals = baseNames.map((name) => byBase.filter((p) => p.baseName === name).reduce((sum, p) => sum + p.total, 0));

  return (
    <div className="space-y-6">
      <AnalyticsFilterBar bases={bases} isSuperAdmin={isSuperAdmin} value={filter} onChange={setFilter} />

      <div className={`grid grid-cols-2 lg:grid-cols-4 gap-4 transition-opacity ${loading ? "opacity-60" : ""}`}>
        <StatTile label="Total for period" value={formatMoney(periodTotal)} hint={`${trend.length} month${trend.length === 1 ? "" : "s"}`} />
        {last && <StatTile label={formatMonthLabel(last.month)} value={formatMoney(last.total)} hint="Latest month in range" />}
        {monthOverMonth && monthChange ? (
          <StatTile
            label={changeLabel}
            value={`${monthOverMonth.value >= 0 ? "+" : ""}${monthOverMonth.value.toFixed(1)}%`}
            delta={{ value: monthOverMonth.value, direction: monthOverMonth.direction }}
            hint={`${windowLabel(monthChange.current)} (${formatMoney(monthChange.current.total)}) vs ${windowLabel(monthChange.previous)} (${formatMoney(monthChange.previous.total)})`}
          />
        ) : (
          <StatTile
            label={changeLabel}
            value="—"
            hint={monthChange ? `No offerings in ${windowLabel(monthChange.previous)} to compare with` : "Needs offerings in the previous month"}
          />
        )}
        <StatTile
          label="Per Sunday attendee"
          value={latestPerAttendee?.perAttendee != null ? formatMoney(latestPerAttendee.perAttendee) : "—"}
          hint={
            latestPerAttendee
              ? `${formatMonthLabel(latestPerAttendee.month)}: offerings given at Sunday Services (not transfers or other services) ÷ teens present`
              : undefined
          }
        />
      </div>

      <div className={`grid grid-cols-1 lg:grid-cols-2 gap-6 transition-opacity ${loading ? "opacity-60" : ""}`}>
        <ChartCard className="lg:col-span-2" title="Offerings by month" description="Each bar is one month's offerings, split by how they were given.">
          <StackedBarChart
            title="Offerings by month, cash vs transfer"
            labels={trend.map((p) => formatMonthLabel(p.month))}
            series={[
              { name: "Cash", data: trend.map((p) => p.cash) },
              { name: "Transfer", data: trend.map((p) => p.online) },
              ...(hasOther ? [{ name: "Other", data: otherByMonth }] : []),
            ]}
            formatValue={formatMoney}
          />
        </ChartCard>

        <ChartCard title="By service" description="Which services bring in the most. Top 8 shown; the rest are grouped as Other.">
          <BarComparisonChart
            title="Offerings total by service"
            labels={byService.map((p) => p.service)}
            series={[{ name: "Total", data: byService.map((p) => p.total) }]}
            formatValue={formatMoney}
            horizontal
          />
        </ChartCard>

        <ChartCard title="By type" description="Share of the period's total by payment type.">
          <DonutChart
            title="Offerings total by type"
            labels={byType.map((p) => (p.type === "Online" ? "Transfer" : p.type))}
            data={byType.map((p) => p.total)}
            formatValue={formatMoney}
          />
        </ChartCard>

        <ChartCard
          title="Offering per Sunday attendee"
          description="Each month's offerings given at Sunday Services (linked to the service, or recorded for it on the same day - transfers and other services are left out) divided by the teens present at those services. Gaps mean no Sunday attendance was recorded."
        >
          <LineTrendChart
            title="Offering per Sunday attendee, by month"
            labels={perAttendee.map((p) => formatMonthLabel(p.month))}
            series={[{ name: "Per attendee", data: perAttendee.map((p) => p.perAttendee) }]}
            formatValue={formatMoney}
          />
        </ChartCard>

        {showBaseComparison && (
          <ChartCard title="By base" description="Total offerings per base for the selected period.">
            <BarComparisonChart
              title="Total offerings by base"
              labels={baseNames}
              series={[{ name: "Total", data: baseTotals }]}
              formatValue={formatMoney}
              horizontal
            />
          </ChartCard>
        )}
      </div>
    </div>
  );
}
