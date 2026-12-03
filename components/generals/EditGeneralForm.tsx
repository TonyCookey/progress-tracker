"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { useSession } from "next-auth/react";
import { ROLES, ROLE_LABEL } from "@/lib/roles";
import { useBases } from "@/lib/hooks/useBases";
import { useSyncSelectValue } from "@/lib/hooks/useSyncSelectValue";
import { applyFieldErrors, readApiError } from "@/lib/apiErrors";
import { photoErrorMessage, uploadPersonImage } from "@/lib/uploadImage";
import CreateImageField from "@/components/input/CreateImageField";
import PersonAvatar from "@/components/ui/PersonAvatar";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import { FormActions, FormBody, FormSection } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";

type FormValues = { name: string; username: string; email: string; gender: string; dateOfBirth: string; anniversaryDate: string; baseId: string; role: string };
const FIELDS = ["name", "username", "email", "gender", "dateOfBirth", "anniversaryDate", "baseId", "role"] as const;

export type GeneralRecord = {
  id: string;
  name: string;
  username?: string;
  email: string;
  gender?: string | null;
  dateOfBirth?: string | null;
  anniversaryDate?: string | null;
  baseId?: string;
  role: string;
  imageKey?: string | null;
};

const day = (v?: string | null) => (v ? v.slice(0, 10) : "");
const need = (label: string) => ({ validate: (v: string) => !!v?.trim() || `${label} is required` });

export default function EditGeneralForm({ general, onSuccess, onCancel }: { general: GeneralRecord; onSuccess: () => void; onCancel: () => void }) {
  const toast = useToast();
  const self = useSession().data?.user?.id === general.id;
  const { bases } = useBases();
  const [imageFile, setImageFile] = useState<File | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    defaultValues: {
      name: general.name ?? "",
      username: general.username ?? "",
      email: general.email ?? "",
      gender: general.gender ?? "",
      dateOfBirth: day(general.dateOfBirth),
      anniversaryDate: day(general.anniversaryDate),
      baseId: general.baseId ?? "",
      role: general.role ?? "GENERAL",
    },
  });
  useSyncSelectValue(bases, setValue, "baseId", general.baseId ?? "");

  const onSubmit = async (data: FormValues) => {
    try {
      const res = await fetch(`/api/generals/${general.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const { message, fieldErrors } = await readApiError(res, "Couldn't save the changes");
        toast.error(applyFieldErrors(setError, fieldErrors, FIELDS) ? "Please fix the highlighted fields." : message);
        return;
      }
      if (imageFile) {
        try {
          await uploadPersonImage(imageFile, "general", general.id);
        } catch (err) {
          console.error("Photo upload failed", err);
          toast.error(`Details saved, but the photo was not. ${photoErrorMessage(err)} Save again to retry.`);
          return;
        }
      }
      toast.success("Changes saved");
      onSuccess();
    } catch {
      toast.error("Couldn't reach the server. Try again.");
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <FormBody>
        <FormSection title="Personal details">
          <Input label="Full name" isRequired error={errors.name?.message} {...register("name", need("Name"))} />
          <Select label="Gender" error={errors.gender?.message} {...register("gender")}>
            <option value="">Not set</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
          </Select>
          <Input label="Date of birth" type="date" error={errors.dateOfBirth?.message} {...register("dateOfBirth")} />
          <Input label="Wedding anniversary" type="date" error={errors.anniversaryDate?.message} {...register("anniversaryDate")} />
        </FormSection>
        <FormSection title="Account">
          <Input label="Username" isRequired autoComplete="off" autoCapitalize="none" error={errors.username?.message} {...register("username", need("Username"))} />
          <Input label="Email" type="email" isRequired autoComplete="off" hint="They sign in with this." error={errors.email?.message} {...register("email", need("Email"))} />
          <Select label="Role" isRequired hint={self ? "You can't remove your own Super Admin role." : undefined} error={errors.role?.message} {...register("role")}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </Select>
          <Select label="Base" isRequired error={errors.baseId?.message} {...register("baseId", need("Base"))}>
            <option value="">Select a base</option>
            {bases.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </FormSection>
        <FormSection title="Photo" columns={1}>
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
            {general.imageKey && !imageFile && <PersonAvatar subject="general" id={general.id} imageKey={general.imageKey} alt={`${general.name}'s current photo`} size={64} />}
            <div className="min-w-0 flex-1">
              <CreateImageField onFileChange={setImageFile} />
            </div>
          </div>
        </FormSection>
      </FormBody>
      <FormActions sticky onCancel={onCancel} isSubmitting={isSubmitting} submitLabel="Save changes" submittingLabel="Saving…" />
    </form>
  );
}
