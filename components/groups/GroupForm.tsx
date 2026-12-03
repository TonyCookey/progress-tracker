"use client";

import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { useSyncSelectValue } from "@/lib/hooks/useSyncSelectValue";
import { useBases } from "@/lib/hooks/useBases";
import { applyFieldErrors, readApiError } from "@/lib/apiErrors";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import Textarea from "@/components/ui/Textarea";
import MultiSelect from "@/components/ui/MultiSelect";
import { FormActions, FormBody, FormSection } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";

type FormValues = { name: string; description: string; baseId: string; leaderId: string; supportIds: string[] };
type General = { id: string; name: string; baseId: string };
export type GroupRecord = { id: string; type: "PLATOON" | "SQUAD"; name: string; description?: string | null; baseId?: string; leaderId?: string; supportIds?: string[] };

const FIELDS = ["name", "description", "baseId", "leaderId", "supportIds"] as const;

/** Create (no `group`) or edit a platoon or squad. */
export default function GroupForm({ group, type, onSuccess, onCancel }: { group?: GroupRecord; type: "PLATOON" | "SQUAD"; onSuccess: () => void; onCancel: () => void }) {
  const toast = useToast();
  const noun = type === "PLATOON" ? "platoon" : "squad";
  const { bases, isSuperAdmin, ownBaseId } = useBases();
  const [generals, setGenerals] = useState<General[]>([]);
  const initialBase = group?.baseId ?? (isSuperAdmin ? "" : ownBaseId);
  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    getValues,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    defaultValues: { name: group?.name ?? "", description: group?.description ?? "", baseId: initialBase, leaderId: group?.leaderId ?? "", supportIds: group?.supportIds ?? [] },
  });

  useEffect(() => {
    fetch("/api/generals?limit=1000")
      .then((res) => (res.ok ? res.json() : { generals: [] }))
      .then((data) => setGenerals(data.generals ?? []))
      .catch(() => {});
  }, []);

  useSyncSelectValue(bases, setValue, "baseId", initialBase);
  useSyncSelectValue(generals, setValue, "leaderId", group?.leaderId ?? "");

  const baseId = watch("baseId");
  const leaderId = watch("leaderId");
  // Only people from the chosen base can lead or support it (the server checks too).
  const people = generals.filter((g) => g.baseId === baseId);

  const onSubmit = async (data: FormValues) => {
    try {
      const res = await fetch(group ? `/api/groups/${group.id}` : "/api/groups", {
        method: group ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        // Someone who leads the group isn't also listed as support.
        body: JSON.stringify({ ...data, supportIds: data.supportIds.filter((id) => id !== data.leaderId), type }),
      });
      if (!res.ok) {
        const { message, fieldErrors } = await readApiError(res, `Couldn't save the ${noun}`);
        toast.error(applyFieldErrors(setError, fieldErrors, FIELDS) ? "Please fix the highlighted fields." : message);
        return;
      }
      toast.success(group ? "Changes saved" : `${noun === "squad" ? "Squad" : "Platoon"} created`);
      onSuccess();
    } catch {
      toast.error("Couldn't reach the server. Try again.");
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <FormBody>
        <FormSection>
          <Input label="Name" isRequired error={errors.name?.message} {...register("name", { validate: (v) => !!v.trim() || "Name is required" })} />
          <Select
            label="Base"
            isRequired
            error={errors.baseId?.message}
            {...register("baseId", {
              required: "Base is required",
              onChange: (e) => {
                const inBase = (id: string) => generals.some((g) => g.id === id && g.baseId === e.target.value);
                if (!inBase(getValues("leaderId"))) setValue("leaderId", "");
                setValue("supportIds", getValues("supportIds").filter(inBase));
              },
            })}
          >
            <option value="">Select a base</option>
            {bases.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
          <Textarea label="Description" rows={2} wrapperClassName="md:col-span-2" error={errors.description?.message} {...register("description")} />
        </FormSection>
        <FormSection title="Leadership">
          <Select label="General in charge" isRequired disabled={!baseId} error={errors.leaderId?.message} {...register("leaderId", { required: "Choose who leads it" })}>
            <option value="">{baseId ? "Select a general" : "Choose a base first"}</option>
            {people.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </Select>
          <Controller
            name="supportIds"
            control={control}
            render={({ field }) => (
              <MultiSelect
                id="supportIds"
                label="Supporting generals"
                isDisabled={!baseId}
                placeholder={baseId ? "None" : "Choose a base first"}
                emptyText="Nobody else in this base"
                options={people.filter((g) => g.id !== leaderId).map((g) => ({ value: g.id, label: g.name }))}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                error={errors.supportIds?.message}
              />
            )}
          />
        </FormSection>
      </FormBody>
      <FormActions sticky onCancel={onCancel} isSubmitting={isSubmitting} submitLabel={group ? "Save changes" : `Create ${noun}`} submittingLabel="Saving…" />
    </form>
  );
}
