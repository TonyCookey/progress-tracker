"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { PlusIcon } from "@heroicons/react/24/outline";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import { FormActions, FormBody, FormSection } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { applyFieldErrors, readApiError } from "@/lib/apiErrors";
import { ROLES, ROLE_LABEL } from "@/lib/roles";

type Values = { name: string; username: string; email: string; gender: string; dateOfBirth: string; anniversaryDate: string; role: string; baseId: string };
const FIELDS = ["name", "username", "email", "gender", "dateOfBirth", "anniversaryDate", "role", "baseId"] as const;
const need = (label: string) => ({ required: `${label} is required` });

function AddGeneralForm({ onCreated, onCancel }: { onCreated: (r: { name: string; email: string; tempPassword: string }) => void; onCancel: () => void }) {
  const toast = useToast();
  const [bases, setBases] = useState<{ id: string; name: string }[]>([]);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ defaultValues: { role: "GENERAL" } });

  useEffect(() => {
    fetch("/api/bases")
      .then((res) => (res.ok ? res.json() : []))
      .then(setBases)
      .catch(() => setBases([]));
  }, []);

  const onSubmit = async (data: Values) => {
    try {
      const res = await fetch("/api/generals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      if (!res.ok) {
        const { message, fieldErrors } = await readApiError(res, "Couldn't create the account");
        toast.error(applyFieldErrors(setError, fieldErrors, FIELDS) ? "Please fix the highlighted fields." : message);
        return;
      }
      const { user, tempPassword } = await res.json();
      onCreated({ name: user.name, email: user.email, tempPassword });
    } catch {
      toast.error("Couldn't reach the server. Try again.");
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <FormBody>
        <FormSection title="Account">
          <Input label="Full name" isRequired error={errors.name?.message} {...register("name", need("Name"))} />
          <Input label="Username" isRequired autoComplete="off" error={errors.username?.message} {...register("username", need("Username"))} />
          <Input label="Email" type="email" isRequired autoComplete="off" wrapperClassName="md:col-span-2" error={errors.email?.message} {...register("email", need("Email"))} />
          <Select label="Role" isRequired error={errors.role?.message} {...register("role", need("Role"))}>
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
        <FormSection title="Personal details">
          <Select label="Gender" error={errors.gender?.message} {...register("gender")}>
            <option value="">Not set</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
          </Select>
          <Input label="Date of birth" type="date" error={errors.dateOfBirth?.message} {...register("dateOfBirth")} />
          <Input label="Anniversary date" type="date" error={errors.anniversaryDate?.message} {...register("anniversaryDate")} />
        </FormSection>
      </FormBody>
      <FormActions sticky onCancel={onCancel} isSubmitting={isSubmitting} submitLabel="Create account" submittingLabel="Creating…" />
    </form>
  );
}

export default function AddGeneralModal({ onCreated }: { onCreated?: () => void }) {
  const toast = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [created, setCreated] = useState<{ name: string; email: string; tempPassword: string } | null>(null);

  const open = () => {
    setCreated(null);
    setIsOpen(true);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(created!.tempPassword);
      toast.success("Password copied");
    } catch {
      toast.error("Couldn't copy. Select the password and copy it yourself.");
    }
  };

  return (
    <>
      <Button onClick={open} leftIcon={<PlusIcon className="h-4 w-4" />}>
        Add general
      </Button>
      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title={created ? "Account created" : "Add general"} size="lg">
        {created ? (
          <div className="space-y-4">
            <p className="text-sm text-neutral-600">
              Send {created.name} this temporary password. They sign in as <strong className="break-all">{created.email}</strong> and choose their own. It is shown only once.
            </p>
            <p className="select-all rounded-lg bg-neutral-50 px-4 py-3 text-center font-mono text-lg text-neutral-900">{created.tempPassword}</p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={copy}>
                Copy password
              </Button>
              <Button onClick={() => setIsOpen(false)}>Done</Button>
            </div>
          </div>
        ) : (
          <AddGeneralForm
            onCancel={() => setIsOpen(false)}
            onCreated={(r) => {
              setCreated(r);
              onCreated?.();
            }}
          />
        )}
      </Modal>
    </>
  );
}
