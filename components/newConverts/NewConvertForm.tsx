"use client";

import { useForm } from "react-hook-form";
import { useBases } from "@/lib/hooks/useBases";
import { useSyncSelectValue } from "@/lib/hooks/useSyncSelectValue";
import { applyFieldErrors, readApiError } from "@/lib/apiErrors";
import Checkbox from "@/components/ui/Checkbox";
import Input, { PhoneInput } from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import Textarea from "@/components/ui/Textarea";
import { FormActions, FormBody, FormSection } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";

export type NewConvert = {
  id: string;
  name: string;
  gender: string | null;
  phone: string | null;
  dateOfBirth: string | null;
  baseId: string | null;
  base?: { id: string; name: string } | null;
  date: string;
  invitedBy: string | null;
  followedUp: boolean;
  becameTeen: boolean;
  teenId: string | null;
  notes: string | null;
};

type FormValues = { name: string; gender: string; phone: string; dateOfBirth: string; baseId: string; date: string; invitedBy: string; followedUp: boolean; becameTeen: boolean; notes: string };
const FIELDS = ["name", "gender", "phone", "dateOfBirth", "baseId", "date", "invitedBy", "followedUp", "becameTeen", "notes"] as const;
const day = (v?: string | null) => (v ? v.slice(0, 10) : "");

/** Add (no `newConvert`) or edit a new convert. */
export default function NewConvertForm({ newConvert, onSuccess, onCancel }: { newConvert?: NewConvert; onSuccess: () => void; onCancel: () => void }) {
  const toast = useToast();
  const { bases, isSuperAdmin, ownBaseId } = useBases();
  const initialBase = newConvert ? (newConvert.baseId ?? "") : ownBaseId;
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    defaultValues: {
      name: newConvert?.name ?? "",
      gender: newConvert?.gender ?? "",
      phone: newConvert?.phone ?? "",
      dateOfBirth: day(newConvert?.dateOfBirth),
      baseId: initialBase,
      date: day(newConvert?.date),
      invitedBy: newConvert?.invitedBy ?? "",
      followedUp: newConvert?.followedUp ?? false,
      becameTeen: newConvert?.becameTeen ?? false,
      notes: newConvert?.notes ?? "",
    },
  });
  useSyncSelectValue(bases, setValue, "baseId", initialBase);

  const onSubmit = async (data: FormValues) => {
    try {
      const res = await fetch(newConvert ? `/api/new-converts/${newConvert.id}` : "/api/new-converts", {
        method: newConvert ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, baseId: isSuperAdmin ? data.baseId : newConvert ? newConvert.baseId : ownBaseId }),
      });
      if (!res.ok) {
        const { message, fieldErrors } = await readApiError(res, "Couldn't save the new convert");
        toast.error(applyFieldErrors(setError, fieldErrors, FIELDS) ? "Please fix the highlighted fields." : message);
        return;
      }
      toast.success(newConvert ? "Changes saved" : "New convert added");
      onSuccess();
    } catch {
      toast.error("Couldn't reach the server. Try again.");
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <FormBody>
        <FormSection title="Personal details">
          <Input label="Full name" isRequired autoComplete="off" error={errors.name?.message} {...register("name", { validate: (v) => !!v.trim() || "Name is required" })} />
          <Select label="Gender" error={errors.gender?.message} {...register("gender")}>
            <option value="">Not set</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
          </Select>
          <PhoneInput label="Phone" autoComplete="off" error={errors.phone?.message} {...register("phone")} />
          <Input label="Date of birth" type="date" error={errors.dateOfBirth?.message} {...register("dateOfBirth")} />
        </FormSection>
        <FormSection title="Decision">
          <Input label="Date" type="date" isRequired hint="When they came or converted." error={errors.date?.message} {...register("date", { required: "Date is required" })} />
          {isSuperAdmin && (
            <Select label="Base" isRequired error={errors.baseId?.message} {...register("baseId", { required: "Base is required" })}>
              <option value="">Select a base</option>
              {bases.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          )}
          <Input label="Invited by" error={errors.invitedBy?.message} {...register("invitedBy")} />
        </FormSection>
        <FormSection title="Follow-up">
          <Checkbox id="nc-followedUp" label="Followed up" {...register("followedUp")} />
          <Checkbox
            id="nc-becameTeen"
            label="Became a lieutenant"
            hint="Only marks it here. To add them to the roster, use Make a lieutenant in the ⋯ menu."
            wrapperClassName={newConvert?.teenId ? "hidden" : undefined}
            {...register("becameTeen")}
          />
          <Textarea label="Notes" rows={3} wrapperClassName="md:col-span-2" error={errors.notes?.message} {...register("notes")} />
        </FormSection>
      </FormBody>
      <FormActions sticky onCancel={onCancel} isSubmitting={isSubmitting} submitLabel={newConvert ? "Save changes" : "Add new convert"} submittingLabel="Saving…" />
    </form>
  );
}
