"use client";

import { useForm } from "react-hook-form";
import { useState } from "react";
import CreateImageField from "../input/CreateImageField";
import { photoErrorMessage, uploadPersonImage } from "@/lib/uploadImage";
import { applyFieldErrors, readApiError } from "@/lib/apiErrors";
import { FormActions, FormBody } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import LieutenantFormFields, { TEEN_FORM_FIELDS, TeenFormValues, useTeenFormOptions } from "./LieutenantFormFields";

const STATUS_OPTIONS = [
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Inactive" },
  { value: "LEFT", label: "Left" },
];

export default function CreateLieutenantForm({ onSuccess, onCancel }: { onSuccess: () => void; onCancel?: () => void }) {
  const form = useForm<TeenFormValues>({ defaultValues: { gender: "Male", rank: "LIEUTENANT", status: "ACTIVE", squadIds: [] } });
  const { handleSubmit, reset, setError } = form;
  const toast = useToast();
  const options = useTeenFormOptions();
  const [loading, setLoading] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);

  const onSubmit = async ({ platoon, ...data }: TeenFormValues) => {
    setLoading(true);
    try {
      const res = await fetch("/api/lieutenants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // createTeenSchema takes the platoon as `groupId`.
        body: JSON.stringify({ ...data, groupId: platoon || null, householdId: data.householdId || null }),
      });
      if (!res.ok) {
        const { message, fieldErrors } = await readApiError(res, "Failed to create lieutenant");
        const fieldMessage = applyFieldErrors(setError, fieldErrors, TEEN_FORM_FIELDS, { groupId: "platoon" });
        toast.error(fieldMessage ? "Please fix the highlighted fields." : message);
        return;
      }

      const lieutenant = await res.json();
      if (imageFile && lieutenant.id) {
        try {
          await uploadPersonImage(imageFile, "teen", lieutenant.id);
        } catch (err) {
          console.error("Photo upload failed", err);
          toast.error(`Lieutenant created, but the photo was not added. ${photoErrorMessage(err)} Edit the lieutenant to try the photo again.`);
          // Already saved: close the form so a second submit can't create a duplicate.
          reset();
          onSuccess();
          return;
        }
      }
      reset();
      toast.success("Lieutenant created successfully");
      onSuccess();
    } catch (err) {
      console.error("Failed to create lieutenant", err);
      toast.error("Failed to create lieutenant");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <FormBody>
        <LieutenantFormFields form={form} options={options} statusOptions={STATUS_OPTIONS} photo={<CreateImageField onFileChange={setImageFile} />} />
      </FormBody>
      <FormActions sticky onCancel={onCancel} isSubmitting={loading} submitLabel="Create lieutenant" submittingLabel="Creating…" />
    </form>
  );
}
