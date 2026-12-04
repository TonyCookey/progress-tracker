"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { formatMoney } from "@/lib/formatMoney";
import { formatDateUTC } from "@/lib/formatDate";
import { readApiError } from "@/lib/apiErrors";
import { splitIncome, sumItems } from "@/lib/reports/income";
import type { MonthlyReportData } from "@/lib/reports/monthly";
import { sanitizeRichText } from "@/lib/richText";
import LoadingSpinner from "../common/LoadingSpinner";
import MoneyList, { type MoneyItem } from "./MoneyList";
import PointsEditor from "./PointsEditor";
import Card from "@/components/ui/Card";
import Select from "@/components/ui/Select";
import Input from "@/components/ui/Input";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import RichTextEditor from "@/components/ui/RichTextEditor";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/Toast";

type Option = { id: string; name: string; label?: string | null };

type Values = {
  openingBalance: string;
  /** Blank = whatever offerings the app has. */
  offerings: string;
  otherIncome: MoneyItem[];
  expenses: MoneyItem[];
  theme: string;
  sundayTeaching: string;
  victories: string[];
  challenges: string[];
  plans: string[];
  updateOnTeens: string;
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);
const moneyItems = (v: unknown): MoneyItem[] => (Array.isArray(v) ? v.map((e: any) => ({ description: text(e.description), amount: text(e.amount) })) : []);
const text = (v: unknown) => (v === null || v === undefined ? "" : String(v));

export type ReportSelection = { baseId: string; month: number; year: number };

export default function MonthlyReportBuilder({ initial, onSaved, onDirtyChange }: { initial?: ReportSelection; onSaved?: () => void; onDirtyChange?: (dirty: boolean) => void } = {}) {
  const user = useSession().data?.user;
  const isSuperAdmin = user?.role === "SUPERADMIN";
  const toast = useToast();
  const [confirm, confirmDialog] = useConfirm();

  const now = new Date();
  const [bases, setBases] = useState<Option[]>([]);
  const [selection, setSelection] = useState<ReportSelection>(initial ?? { baseId: "", month: now.getMonth() + 1, year: now.getFullYear() });
  const [auto, setAuto] = useState<MonthlyReportData | null>(null);
  const [values, setValues] = useState<Values | null>(null);
  const [saved, setSaved] = useState("");
  const [status, setStatus] = useState<"DRAFT" | "FINAL" | null>(null);
  const [oldLayout, setOldLayout] = useState(false);
  const [failed, setFailed] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<"save" | "generate" | null>(null);
  const [loadId, setLoadId] = useState(0);
  const request = useRef(0);

  const { baseId, month, year } = selection;
  const dirty = !!values && JSON.stringify(values) !== saved;

  useEffect(() => {
    if (!user) return;
    if (isSuperAdmin) {
      fetch("/api/bases")
        .then((res) => (res.ok ? res.json() : Promise.reject()))
        .then((all: Option[]) => {
          setBases(all);
          setSelection((s) => (s.baseId || !all.length ? s : { ...s, baseId: all[0].id }));
        })
        .catch(() => setFailed(true));
    } else if (user.baseId) setSelection((s) => (s.baseId ? s : { ...s, baseId: user.baseId }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, isSuperAdmin]);

  const load = async () => {
    if (!baseId) return;
    const id = ++request.current;
    setValues(null);
    setFailed(false);
    setErrors({});
    try {
      const res = await fetch(`/api/reports/monthly?baseId=${baseId}&month=${month}&year=${year}`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      const { auto, draft } = await res.json();
      // A newer month was picked while this one loaded.
      if (id !== request.current) return;
      const otherIncome = moneyItems(draft?.incomeItems);
      const next: Values = {
        openingBalance: text(draft?.openingBalance),
        offerings: draft?.income == null ? "" : text(splitIncome(Number(draft.income), draft.incomeItems ?? [], 0).offerings),
        otherIncome,
        expenses: moneyItems(draft?.expenseItems),
        theme: text(draft?.theme),
        sundayTeaching: sanitizeRichText(draft?.sundayTeaching),
        victories: list(draft?.victories),
        challenges: list(draft?.challenges),
        plans: list(draft?.plans),
        updateOnTeens: sanitizeRichText(draft?.updateOnTeens),
      };
      setAuto(auto);
      setStatus(draft?.status ?? null);
      setOldLayout(draft?.status === "FINAL" && draft?.dataJson?.version !== 2);
      setValues(next);
      setSaved(JSON.stringify(next));
      setLoadId(id);
    } catch {
      if (id === request.current) setFailed(true);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseId, month, year]);

  useEffect(() => {
    onDirtyChange?.(dirty);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const pick = async (change: Partial<ReportSelection>) => {
    if (dirty && !(await confirm({ title: "Leave without saving?", description: "Your changes to this report haven't been saved.", confirmLabel: "Leave", tone: "danger" }))) return;
    setSelection((s) => ({ ...s, ...change }));
  };

  const set = <K extends keyof Values>(key: K, value: Values[K]) => {
    setValues((v) => v && { ...v, [key]: value });
    setErrors((e) => (e[key] ? { ...e, [key]: "" } : e));
  };
  // Untouched rows are ignored; a half-filled one is an error.
  const filled = (items: MoneyItem[]) => items.filter((e) => e.description.trim() || Number(e.amount));
  const toSend = (items: MoneyItem[]) => filled(items).map((e) => ({ description: e.description.trim(), amount: Number(e.amount) || 0 }));

  const save = async (forGenerate: boolean): Promise<boolean> => {
    if (!values) return false;
    const found: Record<string, string> = {};
    if (Number(values.offerings) < 0) found.offerings = "Offerings can't be negative.";
    for (const [key, one, many] of [["otherIncome", "income line", "Other income"], ["expenses", "expense", "Expenses"]] as const) {
      const items = filled(values[key]);
      if (items.some((e) => !e.description.trim())) found[key] = `Every ${one} needs a description.`;
      if (items.some((e) => Number(e.amount) < 0)) found[key] = `${many} can't be negative.`;
    }
    if (forGenerate && values.openingBalance === "") found.openingBalance = "Enter the opening balance (0 if there was none)";
    setErrors(found);
    if (Object.keys(found).length) {
      toast.error(Object.values(found)[0]);
      document.getElementById(["openingBalance", "offerings", "otherIncome", "expenses"].find((key) => found[key])!)?.scrollIntoView({ block: "center", behavior: "smooth" });
      return false;
    }
    const res = await fetch("/api/reports/monthly", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        baseId,
        month,
        year,
        openingBalance: values.openingBalance === "" ? null : Number(values.openingBalance),
        income: values.offerings === "" ? null : sumItems([{ amount: values.offerings }, ...values.otherIncome]),
        incomeItems: toSend(values.otherIncome),
        expenseItems: toSend(values.expenses),
        theme: values.theme,
        sundayTeaching: values.sundayTeaching,
        victories: values.victories,
        challenges: values.challenges,
        plans: values.plans,
        updateOnTeens: values.updateOnTeens,
      }),
    });
    if (!res.ok) {
      const { message, fieldErrors } = await readApiError(res, "Couldn't save the report");
      toast.error(Object.values(fieldErrors)[0]?.[0] ?? message);
      return false;
    }
    setSaved(JSON.stringify(values));
    setStatus((await res.json()).status);
    return true;
  };

  const onSave = async () => {
    setBusy("save");
    try {
      if (!(await save(false))) return;
      toast.success("Report saved");
      onSaved?.();
    } catch {
      toast.error("Couldn't reach the server. Try again.");
    } finally {
      setBusy(null);
    }
  };

  const onGenerate = async () => {
    if (
      oldLayout &&
      !(await confirm({ title: "Remake this report in the new design?", description: "It was generated in the old design. Past reports will download the new version from now on.", confirmLabel: "Remake report" }))
    )
      return;
    setBusy("generate");
    try {
      if (!(await save(true))) return;
      const res = await fetch("/api/reports/monthly/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ baseId, month, year }),
      });
      if (!res.ok) return void toast.error((await readApiError(res, "Couldn't create the PowerPoint")).message);
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? `report-${year}-${month}.pptx`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("PowerPoint downloaded");
      setStatus("FINAL");
      setOldLayout(false);
      onSaved?.();
    } catch {
      toast.error("Couldn't reach the server. Try again.");
    } finally {
      setBusy(null);
    }
  };

  const years = Array.from(new Set([...Array.from({ length: 4 }, (_, i) => now.getFullYear() - 2 + i), year])).sort();
  const opening = Number(values?.openingBalance) || 0;
  const appOfferings = auto?.offeringsTotal.total ?? 0;
  const offerings = values?.offerings ? Number(values.offerings) : appOfferings;
  const other = sumItems(values?.otherIncome ?? []);
  const income = sumItems([{ amount: offerings }, { amount: other }]);
  const spent = sumItems(values?.expenses ?? []);
  const gap = sumItems([{ amount: offerings }, { amount: -appOfferings }]);
  const attendance = auto?.attendance;
  const previous = attendance?.trend[attendance.trend.length - 2];

  return (
    <div className="space-y-6">
      <Card className="flex flex-col gap-3 sm:flex-row sm:items-center">
        {isSuperAdmin && (
          <Select aria-label="Base" value={baseId} onChange={(e) => pick({ baseId: e.target.value })}>
            {bases.map((base) => (
              <option key={base.id} value={base.id}>
                {base.name}
              </option>
            ))}
          </Select>
        )}
        <Select aria-label="Month" value={month} onChange={(e) => pick({ month: Number(e.target.value) })}>
          {MONTHS.map((m, i) => (
            <option key={m} value={i + 1}>
              {m}
            </option>
          ))}
        </Select>
        <Select aria-label="Year" value={year} onChange={(e) => pick({ year: Number(e.target.value) })}>
          {years.map((y) => (
            <option key={y}>{y}</option>
          ))}
        </Select>
        {status && (
          <Badge tone={status === "FINAL" ? "success" : "warning"} className="shrink-0">
            {status === "FINAL" ? "Generated" : "Draft"}
          </Badge>
        )}
      </Card>

      {failed ? (
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-neutral-600">Couldn&apos;t load this report.</p>
          <Button variant="secondary" size="sm" onClick={load}>
            Try again
          </Button>
        </Card>
      ) : !values || !auto ? (
        <LoadingSpinner />
      ) : (
        <form
          className="space-y-6"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            onSave();
          }}
        >
          <Section title="Executive Summary" description="You only write the theme. The rest comes from the app.">
            <Input id="theme" label="Theme for the month" maxLength={160} value={values.theme} onChange={(e) => set("theme", e.target.value)} />
            <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
              <Figure
                label="Average Sunday attendance"
                value={attendance?.average ?? "Not recorded"}
                note={attendance?.average != null && previous?.average != null ? `${MONTHS[previous.month - 1]}: ${previous.average}` : undefined}
              />
              <Figure label="Members" value={auto.membership} />
              <Figure label="New converts" value={auto.newConverts.count} />
              <Figure label="First timers" value={auto.firstTimers ?? 0} />
            </dl>
          </Section>

          <Section title="Sunday Service">
            <p className="mb-4 text-sm text-neutral-600">
              {attendance?.sundays.length
                ? `Attendance: ${attendance.sundays.map((s) => `${formatDateUTC(s.date, { day: "numeric", month: "short" })} (${s.count})`).join(", ")}`
                : "No Sunday Service attendance has been taken for this month."}
            </p>
            <RichTextEditor
              key={`teaching-${loadId}`}
              id="sundayTeaching"
              label="Sunday Teaching Summary"
              hint="A brief synopsis of what was taught."
              suggestedLength={700}
              defaultValue={values.sundayTeaching}
              onChange={(html) => set("sundayTeaching", html)}
            />
          </Section>

          <Section title="Financial Summary" description="From the bank statement.">
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <Input
                id="openingBalance"
                type="number"
                inputMode="decimal"
                step="0.01"
                label="Opening balance (₦)"
                isRequired
                error={errors.openingBalance}
                hint="Type it each month. It is never carried over."
                value={values.openingBalance}
                onChange={(e) => set("openingBalance", e.target.value)}
              />
              <Input
                id="offerings"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                label="Offerings (₦)"
                placeholder={String(appOfferings)}
                error={errors.offerings}
                hint={
                  gap === 0
                    ? `Leave empty to use the offerings in the app (${formatMoney(appOfferings)}).`
                    : gap > 0
                      ? `${formatMoney(gap)} more than the offerings in the app (${formatMoney(appOfferings)}). If that is tithes or seeds, list it under Other income instead.`
                      : `${formatMoney(-gap)} less than the offerings in the app (${formatMoney(appOfferings)}). Please check it.`
                }
                value={values.offerings}
                onChange={(e) => set("offerings", e.target.value)}
              />
            </div>

            <MoneyList
              id="otherIncome"
              title="Other income"
              noun="other income"
              hint="Money on the statement that isn't an offering in the app, such as tithes and seeds."
              placeholder="What it was, e.g. Tithes"
              items={values.otherIncome}
              error={errors.otherIncome}
              onChange={(items) => set("otherIncome", items)}
            />
            <MoneyList id="expenses" title="Expenses" noun="expense" placeholder="What it was for" items={values.expenses} error={errors.expenses} onChange={(items) => set("expenses", items)} />

            <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-neutral-200 pt-4 md:grid-cols-4">
              <Figure label="Opening balance" value={formatMoney(opening)} />
              <Figure label="Total income" value={formatMoney(income)} note={other ? `Offerings ${formatMoney(offerings)} + other ${formatMoney(other)}` : undefined} />
              <Figure label="Total expenses" value={formatMoney(spent)} />
              <Figure label="Closing balance" value={formatMoney(opening + income - spent)} />
            </dl>
          </Section>

          <Section title="Victories, Challenges and Plans" description="Short points. Press Enter to add the next one, or paste a list.">
            <div className="grid grid-cols-1 gap-8 2xl:grid-cols-3">
              <PointsEditor id="victories" label="Victories" addLabel="Add victory" items={values.victories} onChange={(v) => set("victories", v)} />
              <PointsEditor id="challenges" label="Challenges" addLabel="Add challenge" items={values.challenges} onChange={(v) => set("challenges", v)} />
              <PointsEditor id="plans" label="Plans" addLabel="Add plan" items={values.plans} onChange={(v) => set("plans", v)} />
            </div>
          </Section>

          <Section title="Update on Teens">
            <RichTextEditor key={`update-${loadId}`} id="updateOnTeens" label="Update" suggestedLength={1200} defaultValue={values.updateOnTeens} onChange={(html) => set("updateOnTeens", html)} />
          </Section>

          <div className="sticky bottom-0 z-10 -mx-4 flex items-center justify-end gap-3 border-t border-neutral-200 bg-neutral-50/95 px-4 py-3 backdrop-blur">
            <p className="mr-auto hidden text-xs text-neutral-500 sm:block" aria-live="polite">
              {dirty ? "Unsaved changes" : "Sections left empty don't appear in the report."}
            </p>
            <Button type="submit" variant="secondary" disabled={!!busy} isLoading={busy === "save"}>
              {busy === "save" ? "Saving…" : "Save draft"}
            </Button>
            <Button type="button" onClick={onGenerate} disabled={!!busy} isLoading={busy === "generate"}>
              {busy === "generate" ? "Creating…" : "Download PowerPoint"}
            </Button>
          </div>
        </form>
      )}
      {confirmDialog}
    </div>
  );
}

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <Card>
      <h2 className="text-base font-semibold text-neutral-900">{title}</h2>
      {description && <p className="mt-0.5 text-sm text-neutral-500">{description}</p>}
      <div className="mt-4">{children}</div>
    </Card>
  );
}

function Figure({ label, value, note }: { label: string; value: React.ReactNode; note?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-neutral-500">{label}</dt>
      <dd className="break-words text-lg font-semibold tabular-nums text-neutral-900">{value}</dd>
      {note && <dd className="text-xs text-neutral-500">{note}</dd>}
    </div>
  );
}
