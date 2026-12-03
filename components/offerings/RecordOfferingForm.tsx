"use client";

import { useForm } from "react-hook-form";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useSyncSelectValue } from "@/lib/hooks/useSyncSelectValue";
import { formatDate } from "@/lib/formatDate";
import Card from "@/components/ui/Card";
import Input from "@/components/ui/Input";
import Textarea from "@/components/ui/Textarea";
import UiSelect from "@/components/ui/Select";
import BackLink from "@/components/ui/BackLink";
import PageHeader from "@/components/ui/PageHeader";
import { FormActions, FormBody, FormSection } from "@/components/ui/Form";
import { useBases } from "@/lib/hooks/useBases";
import { useToast } from "@/components/ui/Toast";

type RefDataOption = { id: string; key: string; label: string; active: boolean };

/** The bits of an Activity the form needs (S17 link). */
export type OfferingActivity = {
  id: string;
  name: string;
  date: string;
  type?: string;
  baseId?: string | null;
  isCrossBase?: boolean;
  base?: { name: string } | null;
};

type Offering = {
  id: string;
  service: string;
  amount: number | string;
  date: string;
  notes?: string | null;
  type?: string | null;
  baseId?: string | null;
  isCrossBase?: boolean;
  activityId?: string | null;
  activity?: OfferingActivity | null;
};

type FormValues = {
  service: string;
  amount: string | number;
  date: string;
  notes: string;
  type: string;
  baseId: string;
  activityId: string;
};

const baseValueOf = (r: { baseId?: string | null; isCrossBase?: boolean }) => (r.isCrossBase || !r.baseId ? "cross-base" : r.baseId);
const dayOf = (d: string) => new Date(d).toISOString().slice(0, 10);

/**
 * Record / edit an offering.
 * - `activity`: record FOR that activity (S17) - service, date and base come from it and are
 *   shown read-only; only amount, type and notes are asked for. Used in the activity page modal.
 * - otherwise an optional "Activity" picker links the offering to a recent activity of the
 *   chosen base (picking one fills service + date).
 * - `onSaved`: called after a successful save instead of navigating to the offerings list.
 */
export default function RecordOfferingForm({
  offering,
  activity: lockedActivity,
  onSaved,
  onCancel,
}: {
  offering?: Offering;
  activity?: OfferingActivity;
  onSaved?: () => void;
  onCancel?: () => void;
}) {
  const isEdit = !!offering;
  const locked = !!lockedActivity;
  const embedded = locked || !!onSaved;
  const { bases, isSuperAdmin, ownBaseId } = useBases();
  const initialBase = offering ? baseValueOf(offering) : isSuperAdmin ? "" : ownBaseId;
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    setError,
    clearErrors,
    formState: { isSubmitting, errors },
  } = useForm<FormValues>({
    defaultValues: {
      service: offering?.service ?? "",
      amount: offering?.amount ?? "",
      date: offering?.date ? dayOf(offering.date) : "",
      notes: offering?.notes ?? "",
      type: offering?.type ?? "",
      baseId: initialBase,
      activityId: offering?.activityId ?? "",
    },
  });
  const router = useRouter();
  const toast = useToast();

  const [offeringTypes, setOfferingTypes] = useState<RefDataOption[]>([]);
  const [activitySearch, setActivitySearch] = useState("");
  const [activities, setActivities] = useState<OfferingActivity[]>([]);
  const [activitiesLoading, setActivitiesLoading] = useState(false);

  useEffect(() => {
    const fetchOfferingTypes = async () => {
      const res = await fetch(`/api/refdata?category=offering_type${isEdit ? "&includeInactive=true" : ""}`);
      if (!res.ok) return;
      setOfferingTypes(await res.json());
    };

    fetchOfferingTypes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useSyncSelectValue(bases, setValue, "baseId", initialBase);
  useSyncSelectValue(offeringTypes, setValue, "type", offering?.type ?? "");

  const baseId = watch("baseId");
  const activityId = watch("activityId");

  // Activity picker: recent activities for the chosen base (or cross-base ones for a
  // cross-base offering), searchable by name. Debounced so typing doesn't spam the API.
  useEffect(() => {
    if (locked) return;
    const params = new URLSearchParams({ limit: "25" });
    if (baseId) params.set("baseId", baseId);
    if (activitySearch.trim()) params.set("search", activitySearch.trim());
    let cancelled = false;
    const t = setTimeout(async () => {
      setActivitiesLoading(true);
      try {
        const res = await fetch(`/api/activities?${params}`);
        const data = res.ok ? await res.json() : [];
        if (!cancelled) setActivities(Array.isArray(data) ? data : []);
      } finally {
        if (!cancelled) setActivitiesLoading(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [locked, baseId, activitySearch]);

  // Keep the current link selectable even when it's not in the latest search page.
  const activityOptions = useMemo(() => {
    const current = offering?.activity;
    if (current && current.id === activityId && !activities.some((a) => a.id === current.id)) return [current, ...activities];
    return activities;
  }, [activities, offering?.activity, activityId]);

  // Base changed to one the selected activity isn't in → drop the link (the API would reject it).
  useEffect(() => {
    if (locked || !activityId) return;
    const a = activityOptions.find((x) => x.id === activityId);
    if (a && baseId && baseValueOf(a) !== baseId) setValue("activityId", "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseId]);

  const onPickActivity = (id: string) => {
    setValue("activityId", id);
    clearErrors("activityId");
    const a = activityOptions.find((x) => x.id === id);
    if (!a) return;
    setValue("service", a.name, { shouldValidate: true });
    setValue("date", dayOf(a.date), { shouldValidate: true });
    if (!baseId) setValue("baseId", baseValueOf(a));
  };

  const onSubmit = async (form: FormValues) => {
    const payload: Record<string, unknown> = locked
      ? // Service/date/base default server-side from the activity - no retyping.
        { activityId: lockedActivity!.id, amount: form.amount, type: form.type, notes: form.notes }
      : {
          service: form.service,
          amount: form.amount,
          date: form.date,
          notes: form.notes,
          type: form.type,
          activityId: form.activityId || null,
          ...(form.baseId === "cross-base" ? { baseId: null, isCrossBase: true } : { baseId: form.baseId || null, isCrossBase: false }),
        };
    try {
      const res = await fetch(isEdit ? `/api/offerings/${offering!.id}` : "/api/offerings", {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        const fieldErrors: Record<string, string[]> = data.fieldErrors ?? {};
        for (const [field, msgs] of Object.entries(fieldErrors)) {
          if (field in form) setError(field as keyof FormValues, { type: "server", message: msgs[0] });
        }
        toast.error(Object.values(fieldErrors)[0]?.[0] ?? data.error ?? `Failed to ${isEdit ? "update" : "record"} offering`);
        return;
      }
      toast.success(isEdit ? "Changes saved" : "Offering recorded");
      if (onSaved) onSaved();
      else router.push("/dashboard/offerings");
    } catch (error) {
      console.error(`Failed to ${isEdit ? "update" : "record"} offering:`, error);
      toast.error(`Failed to ${isEdit ? "update" : "record"} offering`);
    }
  };

  const typeSelect = (
    <UiSelect id="type" label="Type" isRequired {...register("type", { required: "Choose a type" })} error={errors.type?.message}>
      <option value="">Select a type</option>
      {offeringTypes.map((t) => (
        <option key={t.id} value={t.key}>
          {t.label}
          {!t.active ? " (inactive)" : ""}
        </option>
      ))}
    </UiSelect>
  );
  const amountInput = (
    <Input
      id="amount"
      type="number"
      inputMode="decimal"
      step="0.01"
      min="0"
      label="Amount (₦)"
      isRequired
      {...register("amount", { required: "Amount is required", validate: (v) => Number(v) >= 0 || "Amount can't be negative" })}
      error={errors.amount?.message}
    />
  );
  const actions = (
    <FormActions sticky={locked} onCancel={onCancel ?? (embedded ? undefined : () => router.push("/dashboard/offerings"))} isSubmitting={isSubmitting} submitLabel={isEdit ? "Save changes" : "Record offering"} submittingLabel="Saving…" />
  );

  if (locked)
    return (
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="mb-4 rounded-lg bg-neutral-50 px-3 py-2 text-sm text-neutral-700">
          <span className="font-medium text-neutral-900">{lockedActivity!.name}</span>
          <span className="text-neutral-500">
            {" "}
            · {formatDate(lockedActivity!.date)} · {lockedActivity!.isCrossBase || !lockedActivity!.baseId ? "Cross base" : (lockedActivity!.base?.name ?? "Base")}
          </span>
          <p className="mt-1 text-xs text-neutral-500">Service, date and base are taken from this activity.</p>
        </div>
        <FormBody>
          <FormSection>
            {amountInput}
            {typeSelect}
            <Textarea id="notes" label="Notes" wrapperClassName="md:col-span-2" {...register("notes")} rows={2} />
          </FormSection>
        </FormBody>
        {actions}
      </form>
    );

  const body = (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <FormBody>
        <FormSection title="Where it was given">
          <UiSelect id="baseId" label="Base" isRequired {...register("baseId", { required: "Base is required" })} error={errors.baseId?.message}>
            <option value="">Select a base</option>
            {isSuperAdmin && <option value="cross-base">Cross base</option>}
            {bases.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </UiSelect>
          <Input id="activitySearch" type="search" label="Find an activity" placeholder="Search recent activities…" value={activitySearch} onChange={(e) => setActivitySearch(e.target.value)} />
          <UiSelect
            id="activityId"
            label="Activity"
            wrapperClassName="md:col-span-2"
            value={activityId}
            onChange={(e) => onPickActivity(e.target.value)}
            error={errors.activityId?.message}
            hint={
              !activitiesLoading && !activityOptions.length
                ? `No activities found${activitySearch ? ` for “${activitySearch}”` : " for this base"}.`
                : "Links the offering to its service. Leave unlinked for things like month-start transfers."
            }
          >
            <option value="">{activitiesLoading ? "Loading activities…" : "Not linked to an activity"}</option>
            {activityOptions.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} · {formatDate(a.date)}
                {!baseId ? ` · ${a.isCrossBase || !a.baseId ? "Cross base" : (a.base?.name ?? "")}` : ""}
              </option>
            ))}
          </UiSelect>
          <Input id="service" label="Service" isRequired {...register("service", { required: "Service is required" })} error={errors.service?.message} />
          <Input id="date" type="date" label="Date" isRequired {...register("date", { required: "Date is required" })} error={errors.date?.message} />
        </FormSection>
        <FormSection title="Offering">
          {amountInput}
          {typeSelect}
          <Textarea id="notes" label="Notes" wrapperClassName="md:col-span-2" {...register("notes")} rows={2} />
        </FormSection>
      </FormBody>
      {actions}
    </form>
  );
  if (embedded) return body;
  return (
    <div className="mx-auto max-w-3xl p-4 md:p-6">
      <div className="mb-3">
        <BackLink href="/dashboard/offerings">Offerings</BackLink>
      </div>
      <PageHeader title={isEdit ? "Edit offering" : "Record offering"} />
      <Card>{body}</Card>
    </div>
  );
}
