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

export type FirstTimer = {
  id: string;
  name: string;
  gender: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  dateOfBirth: string | null;
  school: string | null;
  guardianName: string | null;
  guardianPhone: string | null;
  baseId: string;
  base?: { id: string; name: string } | null;
  visitDate: string;
  invitedBy: string | null;
  howHeard: string | null;
  followedUp: boolean;
  returned: boolean;
  teenId: string | null;
  notes: string | null;
};

type FormData = {
  name: string;
  gender: string;
  phone: string;
  email: string;
  address: string;
  dateOfBirth: string;
  school: string;
  guardianName: string;
  guardianPhone: string;
  baseId: string;
  visitDate: string;
  invitedBy: string;
  howHeard: string;
  followedUp: boolean;
  returned: boolean;
  notes: string;
};

const FIELDS = ["name", "gender", "phone", "email", "address", "dateOfBirth", "school", "guardianName", "guardianPhone", "baseId", "visitDate", "invitedBy", "howHeard", "followedUp", "returned", "notes"] as const;

const toDateInput = (v: string | null | undefined) => (v ? v.slice(0, 10) : "");

export default function FirstTimerForm({ firstTimer, onSuccess, onCancel }: { firstTimer?: FirstTimer; onSuccess: () => void; onCancel: () => void }) {
  const isEdit = !!firstTimer;
  const { bases, isSuperAdmin, ownBaseId } = useBases();
  const initialBase = firstTimer?.baseId ?? ownBaseId;
  const toast = useToast();

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    defaultValues: {
      name: firstTimer?.name ?? "",
      gender: firstTimer?.gender ?? "",
      phone: firstTimer?.phone ?? "",
      email: firstTimer?.email ?? "",
      address: firstTimer?.address ?? "",
      dateOfBirth: toDateInput(firstTimer?.dateOfBirth),
      school: firstTimer?.school ?? "",
      guardianName: firstTimer?.guardianName ?? "",
      guardianPhone: firstTimer?.guardianPhone ?? "",
      baseId: initialBase,
      visitDate: toDateInput(firstTimer?.visitDate) || new Date().toISOString().slice(0, 10),
      invitedBy: firstTimer?.invitedBy ?? "",
      howHeard: firstTimer?.howHeard ?? "",
      followedUp: firstTimer?.followedUp ?? false,
      returned: firstTimer?.returned ?? false,
      notes: firstTimer?.notes ?? "",
    },
  });

  useSyncSelectValue(bases, setValue, "baseId", initialBase);

  const onSubmit = async (data: FormData) => {
    try {
      const res = await fetch(isEdit ? `/api/first-timers/${firstTimer!.id}` : "/api/first-timers", {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, baseId: isSuperAdmin ? data.baseId : initialBase }),
      });
      if (!res.ok) {
        const { message, fieldErrors } = await readApiError(res, "Couldn't save the first timer");
        toast.error(applyFieldErrors(setError, fieldErrors, FIELDS) ? "Please fix the highlighted fields." : message);
        return;
      }
      toast.success(isEdit ? "Changes saved" : "First timer added");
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
          <Input label="Email" type="email" autoComplete="off" error={errors.email?.message} {...register("email")} />
          <Input label="Date of birth" type="date" error={errors.dateOfBirth?.message} {...register("dateOfBirth")} />
          <Input label="School" error={errors.school?.message} {...register("school")} />
          <Input label="Address" wrapperClassName="md:col-span-2" error={errors.address?.message} {...register("address")} />
        </FormSection>
        <FormSection title="Guardian">
          <Input label="Guardian name" error={errors.guardianName?.message} {...register("guardianName")} />
          <PhoneInput label="Guardian phone" autoComplete="off" error={errors.guardianPhone?.message} {...register("guardianPhone")} />
        </FormSection>
        <FormSection title="Visit">
          <Input label="Visit date" type="date" isRequired error={errors.visitDate?.message} {...register("visitDate", { required: "Visit date is required" })} />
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
          <Select label="How did they hear about us?" error={errors.howHeard?.message} {...register("howHeard")}>
            <option value="">Not set</option>
            {["Invited by a friend", "Family", "Social media", "Outreach", "Walk-in", "Other"].map((o) => (
              <option key={o}>{o}</option>
            ))}
          </Select>
        </FormSection>
        <FormSection title="Follow-up">
          <Checkbox id="ft-followedUp" label="Followed up" {...register("followedUp")} />
          <Checkbox id="ft-returned" label="Has returned" {...register("returned")} />
          <Textarea label="Notes" rows={3} wrapperClassName="md:col-span-2" error={errors.notes?.message} {...register("notes")} />
        </FormSection>
      </FormBody>
      <FormActions sticky onCancel={onCancel} isSubmitting={isSubmitting} submitLabel={isEdit ? "Save changes" : "Add first timer"} submittingLabel="Saving…" />
    </form>
  );
}
