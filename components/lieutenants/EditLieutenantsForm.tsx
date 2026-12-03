"use client";

import { useForm } from "react-hook-form";
import { useState, useEffect } from "react";
import CreateImageField from "../input/CreateImageField";
import { photoErrorMessage, uploadPersonImage } from "@/lib/uploadImage";
import { useSyncSelectValue } from "@/lib/hooks/useSyncSelectValue";
import { applyFieldErrors, readApiError } from "@/lib/apiErrors";
import PersonAvatar from "@/components/ui/PersonAvatar";
import { FormActions, FormBody } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import LieutenantFormFields, { TEEN_FORM_FIELDS, TeenFormValues, forBase, useTeenFormOptions } from "./LieutenantFormFields";

// The incoming teen record uses the Prisma field name `groupId` for its platoon; the
// update route expects `platoonId` (AGENT.md §9 - sending the wrong key wiped platoons).
type Lieutenant = Partial<Omit<TeenFormValues, "platoon" | "dateOfBirth" | "dateJoined">> & {
  id: string;
  name: string;
  groupId?: string;
  dateOfBirth?: string | null;
  dateJoined?: string | null;
  imageKey?: string | null;
  phone?: string | null;
  address?: string | null;
  school?: string | null;
  guardianName?: string | null;
  guardianPhone?: string | null;
  householdId?: string | null;
};

const toDay = (v?: string | null) => (v ? new Date(v).toISOString().slice(0, 10) : "");

const valuesOf = (lt: Lieutenant): TeenFormValues => ({
  name: lt.name || "",
  gender: lt.gender || "Male",
  dateOfBirth: toDay(lt.dateOfBirth),
  baseId: lt.baseId || "",
  platoon: lt.groupId || "",
  squadIds: lt.squadIds || [],
  householdId: lt.householdId || "",
  phone: lt.phone || "",
  address: lt.address || "",
  school: lt.school || "",
  guardianName: lt.guardianName || "",
  guardianPhone: lt.guardianPhone || "",
  dateJoined: toDay(lt.dateJoined),
  status: lt.status || "ACTIVE",
  rank: lt.rank || "LIEUTENANT",
});

export default function EditLieutenantForm({ lieutenant, onSuccess, onCancel }: { lieutenant: Lieutenant; onSuccess: () => void; onCancel?: () => void }) {
  const toast = useToast();
  const form = useForm<TeenFormValues>({ defaultValues: valuesOf(lieutenant) });
  const { handleSubmit, reset, setValue, setError } = form;
  const options = useTeenFormOptions();
  const [loading, setLoading] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);

  useEffect(() => {
    reset(valuesOf(lieutenant));
  }, [lieutenant, reset]);

  // Old records can point at another base's platoon/squad/household; leave those unselected.
  const inBase = (list: Parameters<typeof forBase>[0], id?: string | null) => (forBase(list, lieutenant.baseId).some((o) => o.id === id) ? id! : "");

  useSyncSelectValue(options.bases, setValue, "baseId", lieutenant.baseId || "");
  useSyncSelectValue(options.platoons, setValue, "platoon", inBase(options.platoons, lieutenant.groupId));
  useSyncSelectValue(options.squads, setValue, "squadIds", (lieutenant.squadIds ?? []).filter((id) => inBase(options.squads, id)));
  useSyncSelectValue(options.households, setValue, "householdId", inBase(options.households, lieutenant.householdId));

  const statusOptions = [
    { value: "ACTIVE", label: "Active" },
    { value: "INACTIVE", label: "Inactive" },
    { value: "LEFT", label: "Left" },
    // Graduation is done from the Graduands page / teen profile (it records a date);
    // listed here only so editing a graduand doesn't reset them.
    ...(lieutenant.status === "GRADUATED" ? [{ value: "GRADUATED", label: "Graduated" }] : []),
  ];

  const onSubmit = async ({ platoon, ...data }: TeenFormValues) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/lieutenants/${lieutenant.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, platoonId: platoon || null, householdId: data.householdId || null }),
      });
      if (!res.ok) {
        const { message, fieldErrors } = await readApiError(res, "Failed to update lieutenant");
        const fieldMessage = applyFieldErrors(setError, fieldErrors, TEEN_FORM_FIELDS, { platoonId: "platoon", groupId: "platoon" });
        toast.error(fieldMessage ? "Please fix the highlighted fields." : message);
        return;
      }

      if (imageFile) {
        try {
          await uploadPersonImage(imageFile, "teen", lieutenant.id);
        } catch (err) {
          console.error("Photo upload failed", err);
          toast.error(`Details saved, but the photo was not. ${photoErrorMessage(err)} Save again to retry.`);
          return;
        }
      }
      toast.success("Lieutenant updated successfully");
      onSuccess();
    } catch (err) {
      toast.error("Failed to update lieutenant");
      console.error("Failed to update lieutenant", err);
    } finally {
      setLoading(false);
    }
  };

  const photo = (
    <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
      {lieutenant.imageKey && !imageFile && (
        <PersonAvatar subject="teen" id={lieutenant.id} imageKey={lieutenant.imageKey} alt={`${lieutenant.name}'s current photo`} size={64} />
      )}
      <div className="min-w-0 flex-1">
        <CreateImageField onFileChange={setImageFile} />
      </div>
    </div>
  );

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <FormBody>
        <LieutenantFormFields form={form} options={options} statusOptions={statusOptions} photo={photo} />
      </FormBody>
      <FormActions sticky onCancel={onCancel} isSubmitting={loading} submitLabel="Save changes" submittingLabel="Saving…" />
    </form>
  );
}
