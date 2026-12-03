"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useBases } from "@/lib/hooks/useBases";
import { useSyncSelectValue } from "@/lib/hooks/useSyncSelectValue";
import { applyFieldErrors, readApiError } from "@/lib/apiErrors";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import { FormActions, FormBody, FormSection } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import type { NewConvert } from "./NewConvertForm";

type FormValues = { name: string; gender: string; dateOfBirth: string; baseId: string; rank: string; groupId: string };
const FIELDS = ["name", "gender", "dateOfBirth", "baseId", "rank", "groupId"] as const;

export default function ConvertToTeenForm({ newConvert, onSuccess, onCancel }: { newConvert: NewConvert; onSuccess: () => void; onCancel: () => void }) {
  const toast = useToast();
  const { bases, isSuperAdmin, ownBaseId } = useBases();
  const [platoons, setPlatoons] = useState<{ id: string; name: string; baseId: string }[]>([]);
  const initialBase = newConvert.baseId ?? ownBaseId;
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    defaultValues: {
      name: newConvert.name,
      gender: newConvert.gender ?? "",
      dateOfBirth: newConvert.dateOfBirth?.slice(0, 10) ?? "",
      baseId: initialBase,
      rank: "LIEUTENANT",
      groupId: "",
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

  const onSubmit = async (data: FormValues) => {
    try {
      const res = await fetch(`/api/new-converts/${newConvert.id}/convert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, baseId, groupId: data.groupId || undefined }),
      });
      if (!res.ok) {
        const { message, fieldErrors } = await readApiError(res, "Couldn't create the lieutenant");
        const shown = applyFieldErrors(setError, fieldErrors, FIELDS);
        toast.error(res.status === 409 ? "They've already been added as a lieutenant." : shown ? "Please fix the highlighted fields." : message);
        return;
      }
      toast.success("Lieutenant created and linked");
      onSuccess();
    } catch {
      toast.error("Couldn't reach the server. Try again.");
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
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
      </FormBody>
      <FormActions sticky onCancel={onCancel} isSubmitting={isSubmitting} submitLabel="Create lieutenant" submittingLabel="Creating…" />
    </form>
  );
}
