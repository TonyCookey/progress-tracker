"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { useForm } from "react-hook-form";
import { CameraIcon, KeyIcon } from "@heroicons/react/24/outline";
import ChangePasswordModal from "@/components/auth/ChangePasswordModal";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import { photoErrorMessage, prepareImage, uploadPersonImage } from "@/lib/uploadImage";
import { applyFieldErrors, readApiError } from "@/lib/apiErrors";
import { roleLabel } from "@/lib/roles";
import Avatar from "@/components/ui/Avatar";
import PersonAvatar from "@/components/ui/PersonAvatar";
import Card from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import PasswordInput from "@/components/ui/PasswordInput";
import Select from "@/components/ui/Select";
import PageHeader from "@/components/ui/PageHeader";
import { FormActions, FormBody, FormSection } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";

type Profile = {
  id: string;
  name: string;
  username: string;
  email: string;
  gender: string | null;
  dateOfBirth: string | null;
  anniversaryDate: string | null;
  role: string;
  base: { name: string } | null;
  imageKey: string | null;
};

type FormValues = { name: string; username: string; email: string; gender: string; dateOfBirth: string; anniversaryDate: string; currentPassword: string };
const FIELDS = ["name", "username", "email", "gender", "dateOfBirth", "anniversaryDate", "currentPassword"] as const;

const day = (v: string | null) => (v ? v.slice(0, 10) : "");
const valuesOf = (p: Profile): FormValues => ({
  name: p.name,
  username: p.username,
  email: p.email,
  gender: p.gender ?? "",
  dateOfBirth: day(p.dateOfBirth),
  anniversaryDate: day(p.anniversaryDate),
  currentPassword: "",
});

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [failed, setFailed] = useState(false);

  const load = async () => {
    setFailed(false);
    try {
      const res = await fetch("/api/profile", { cache: "no-store" });
      if (!res.ok) throw new Error();
      setProfile(await res.json());
    } catch {
      setFailed(true);
    }
  };
  useEffect(() => {
    load();
  }, []);

  return (
    <div className="mx-auto max-w-3xl p-4 md:p-6">
      <PageHeader title="My profile" />
      {profile ? (
        <ProfileEditor profile={profile} onSaved={setProfile} />
      ) : failed ? (
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-neutral-600">Couldn&apos;t load your profile.</p>
          <Button variant="secondary" size="sm" onClick={load}>
            Try again
          </Button>
        </Card>
      ) : (
        <LoadingSpinner />
      )}
    </div>
  );
}

function ProfileEditor({ profile, onSaved }: { profile: Profile; onSaved: (p: Profile) => void }) {
  const { update } = useSession();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    watch,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<FormValues>({ defaultValues: valuesOf(profile) });

  const emailChanged = watch("email").trim().toLowerCase() !== profile.email.trim().toLowerCase();

  const onSubmit = async (data: FormValues) => {
    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, currentPassword: emailChanged ? data.currentPassword : undefined }),
      });
      if (!res.ok) {
        const { message, fieldErrors } = await readApiError(res, "Couldn't save your profile");
        const shown = applyFieldErrors(setError, fieldErrors, FIELDS);
        toast.error(shown ? "Please fix the highlighted fields." : message);
        return;
      }
      const saved: Profile = await res.json();
      onSaved(saved);
      reset(valuesOf(saved));
      toast.success(emailChanged ? "Profile saved. Sign in with your new email next time." : "Profile saved");
      // Refreshes the name in the top bar.
      await update();
    } catch {
      toast.error("Couldn't reach the server. Try again.");
    }
  };

  const changePhoto = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      await uploadPersonImage(await prepareImage(file), "general", profile.id);
      const res = await fetch("/api/profile", { cache: "no-store" });
      // Only the photo: anything being typed in the form stays.
      if (res.ok) onSaved({ ...profile, imageKey: (await res.json()).imageKey });
      toast.success("Photo updated");
    } catch (err) {
      console.error("Failed to upload photo", err);
      toast.error(photoErrorMessage(err));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className="space-y-6">
      <Card className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
        {profile.imageKey ? <PersonAvatar subject="general" id={profile.id} imageKey={profile.imageKey} alt="Your photo" size={88} /> : <Avatar name={profile.name} size="lg" />}
        <div className="min-w-0 flex-1">
          <p className="break-words text-xl font-bold text-neutral-900">{profile.name}</p>
          <div className="mt-2 flex flex-wrap justify-center gap-2 sm:justify-start">
            <Badge tone="accent">{roleLabel(profile.role)}</Badge>
            {profile.base && <Badge tone="neutral">{profile.base.name} Base</Badge>}
          </div>
          <p className="mt-2 text-xs text-neutral-500">Your role and base are set by a Super Admin.</p>
        </div>
        <input ref={fileRef} type="file" accept="image/*,.heic,.heif" hidden onChange={(e) => changePhoto(e.target.files?.[0])} />
        <Button type="button" variant="secondary" size="sm" isLoading={uploading} onClick={() => fileRef.current?.click()} leftIcon={<CameraIcon className="h-4 w-4" />}>
          {uploading ? "Uploading…" : profile.imageKey ? "Change photo" : "Add photo"}
        </Button>
      </Card>

      <Card>
        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <FormBody>
            <FormSection title="Personal details">
              <Input label="Full name" isRequired autoComplete="name" error={errors.name?.message} {...register("name", { validate: (v) => !!v.trim() || "Name is required" })} />
              <Select label="Gender" error={errors.gender?.message} {...register("gender")}>
                <option value="">Not set</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
              </Select>
              <Input label="Date of birth" type="date" error={errors.dateOfBirth?.message} {...register("dateOfBirth")} />
              <Input label="Wedding anniversary" type="date" hint="Leave empty if it doesn't apply." error={errors.anniversaryDate?.message} {...register("anniversaryDate")} />
            </FormSection>
            <FormSection title="Account">
              <Input label="Username" isRequired autoComplete="username" autoCapitalize="none" error={errors.username?.message} {...register("username", { validate: (v) => !!v.trim() || "Username is required" })} />
              <Input label="Email" type="email" isRequired autoComplete="email" hint="You sign in with this." error={errors.email?.message} {...register("email", { required: "Email is required" })} />
              {emailChanged && (
                <PasswordInput
                  label="Current password"
                  isRequired
                  hint="Needed because you're changing your email."
                  wrapperClassName="md:col-span-2"
                  autoComplete="current-password"
                  error={errors.currentPassword?.message}
                  {...register("currentPassword")}
                />
              )}
            </FormSection>
          </FormBody>
          <FormActions isSubmitting={isSubmitting} disabled={!isDirty} submitLabel="Save changes" submittingLabel="Saving…" />
        </form>
      </Card>

      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-neutral-900">Password</p>
          <p className="text-sm text-neutral-500">Choose a new one if someone else may know it.</p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => setPasswordOpen(true)} leftIcon={<KeyIcon className="h-4 w-4" />}>
          Change password
        </Button>
      </Card>
      <ChangePasswordModal userId={profile.id} isOpen={passwordOpen} onClose={() => setPasswordOpen(false)} />
    </div>
  );
}
