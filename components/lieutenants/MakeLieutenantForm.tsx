"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useBases } from "@/lib/hooks/useBases";
import { useSyncSelectValue } from "@/lib/hooks/useSyncSelectValue";
import { applyFieldErrors, readApiError } from "@/lib/apiErrors";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import Input, { PhoneInput } from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import { FormActions, FormBody, FormSection } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { formatDate } from "@/lib/formatDate";

/** What a new convert and a first timer have in common; the form starts from these. */
export type LieutenantSource = {
  name: string;
  gender: string | null;
  dateOfBirth: string | null;
  baseId: string | null;
  phone?: string | null;
  address?: string | null;
  school?: string | null;
  guardianName?: string | null;
  guardianPhone?: string | null;
};
type Match = { id: string; name: string; dateOfBirth: string | null; status: string; platoon: { name: string } | null };

const FIELDS = ["name", "gender", "dateOfBirth", "baseId", "rank", "groupId", "phone", "address", "school", "guardianName", "guardianPhone"] as const;
type FormValues = Record<(typeof FIELDS)[number], string>;

/** Creates a lieutenant from a new convert or first timer, or links the record to one who's already there. */
export default function MakeLieutenantForm({ endpoint, record, onSuccess, onCancel }: { endpoint: string; record: LieutenantSource; onSuccess: () => void; onCancel: () => void }) {
  const toast = useToast();
  const { bases, isSuperAdmin, ownBaseId } = useBases();
  const [platoons, setPlatoons] = useState<{ id: string; name: string; baseId: string }[]>([]);
  const [matches, setMatches] = useState<{ teens: Match[]; data: FormValues } | null>(null);
  const [busy, setBusy] = useState(false);
  const initialBase = record.baseId ?? ownBaseId;
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    defaultValues: {
      name: record.name,
      gender: record.gender ?? "",
      dateOfBirth: record.dateOfBirth?.slice(0, 10) ?? "",
      baseId: initialBase,
      rank: "LIEUTENANT",
      groupId: "",
      phone: record.phone ?? "",
      address: record.address ?? "",
      school: record.school ?? "",
      guardianName: record.guardianName ?? "",
      guardianPhone: record.guardianPhone ?? "",
    },
  });
  useSyncSelectValue(bases, setValue, "baseId", initialBase);
  const baseId = isSuperAdmin ? watch("baseId") : ownBaseId;

  useEffect(() => {
    fetch("/api/groups?type=PLATOON")
      .then((res) => (res.ok ? res.json() : []))
      .then(setPlatoons)
      .catch(() => {});
  }, []);

  const send = async (body: object, data: FormValues | null, done: string) => {
    setBusy(true);
    try {
      const res = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (res.ok) {
        toast.success(done);
        onSuccess();
        return;
      }
      const found = res.status === 409 ? (await res.clone().json().catch(() => null))?.matches : null;
      if (found?.length && data) return setMatches({ teens: found, data });
      const { message, fieldErrors } = await readApiError(res, "Couldn't create the lieutenant");
      if (Object.keys(fieldErrors).length) setMatches(null);
      toast.error(applyFieldErrors(setError, fieldErrors, FIELDS) ? "Please fix the highlighted fields." : message);
    } catch {
      toast.error("Couldn't reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const create = (data: FormValues, allowSameName = false) => {
    const optional = Object.fromEntries((["groupId", "phone", "address", "school", "guardianName", "guardianPhone"] as const).map((k) => [k, data[k].trim() || null]));
    return send({ ...data, ...optional, baseId, allowSameName }, data, "Lieutenant created and linked");
  };

  return (
    <form onSubmit={handleSubmit((data) => create(data))} noValidate>
      {matches && (
        <div role="alert" className="space-y-4">
          <p className="text-sm text-neutral-700">There&apos;s already a lieutenant with this name. If it&apos;s the same person, link to them so they aren&apos;t on the roster twice. Linking doesn&apos;t change their details.</p>
          <ul className="divide-y divide-neutral-100 rounded-xl border border-neutral-200">
            {matches.teens.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-neutral-900">{t.name}</p>
                  <p className="text-xs text-neutral-500">{[t.dateOfBirth && `Born ${formatDate(t.dateOfBirth)}`, t.platoon?.name].filter(Boolean).join(" · ") || "No other details"}</p>
                  {t.status !== "ACTIVE" && (
                    <Badge tone="neutral" size="sm">
                      {t.status[0] + t.status.slice(1).toLowerCase()}
                    </Badge>
                  )}
                </div>
                <Button type="button" size="sm" className="shrink-0" disabled={busy} onClick={() => send({ linkTeenId: t.id }, null, `Linked to ${t.name}`)}>
                  Same person
                </Button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" disabled={busy} onClick={() => setMatches(null)}>
              Back
            </Button>
            <Button type="button" variant="secondary" isLoading={busy} onClick={() => create(matches.data, true)}>
              Different person, create new
            </Button>
          </div>
        </div>
      )}
      <div hidden={!!matches}>
        <p className="mb-5 text-sm text-neutral-600">Adds them to the roster and links the two records.</p>
        <FormBody>
          <FormSection>
            <Input label="Full name" isRequired error={errors.name?.message} {...register("name", { validate: (v) => !!v.trim() || "Name is required" })} />
            <Select label="Gender" isRequired error={errors.gender?.message} {...register("gender", { required: "Gender is required" })}>
              <option value="">Select</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
            </Select>
            <Input label="Date of birth" type="date" isRequired error={errors.dateOfBirth?.message} {...register("dateOfBirth", { required: "Date of birth is required" })} />
            <Select label="Rank" isRequired error={errors.rank?.message} {...register("rank")}>
              <option value="LIEUTENANT">Lieutenant</option>
              <option value="CAPTAIN">Captain</option>
            </Select>
            {isSuperAdmin && (
              <Select label="Base" isRequired error={errors.baseId?.message} {...register("baseId", { required: "Base is required", onChange: () => setValue("groupId", "") })}>
                <option value="">Select a base</option>
                {bases.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
            )}
            <Select label="Platoon" error={errors.groupId?.message} {...register("groupId")}>
              <option value="">No platoon yet</option>
              {platoons
                .filter((p) => p.baseId === baseId)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </Select>
          </FormSection>
          <FormSection title="Contact">
            <PhoneInput label="Phone" autoComplete="off" error={errors.phone?.message} {...register("phone")} />
            <Input label="Address" autoComplete="off" error={errors.address?.message} {...register("address")} />
            <Input label="School" autoComplete="off" error={errors.school?.message} {...register("school")} />
            <Input label="Guardian name" autoComplete="off" error={errors.guardianName?.message} {...register("guardianName")} />
            <PhoneInput label="Guardian phone" autoComplete="off" error={errors.guardianPhone?.message} {...register("guardianPhone")} />
          </FormSection>
        </FormBody>
        <FormActions sticky onCancel={onCancel} isSubmitting={isSubmitting || busy} submitLabel="Create lieutenant" submittingLabel="Creating…" />
      </div>
    </form>
  );
}
