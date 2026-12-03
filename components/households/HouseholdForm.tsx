"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { useFieldArray, useForm } from "react-hook-form";
import { PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import Input, { PhoneInput } from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import Button from "@/components/ui/Button";
import { FormActions, FormBody, FormSection } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { applyFieldErrors, readApiError } from "@/lib/apiErrors";

export type HouseholdContact = { id?: string; name: string; relationship: string | null; phone: string | null; isPrimary: boolean };

export type HouseholdFormRecord = { id: string; name: string; address: string | null; baseId?: string | null; contacts: HouseholdContact[] };

type ContactValues = { name: string; relationship: string; phone: string };
type FormValues = { name: string; address: string; baseId: string; contacts: ContactValues[]; primary: string };

const RELATIONSHIPS = ["Mother", "Father", "Guardian", "Grandparent", "Aunt", "Uncle", "Sibling", "Other"];
const MAX_CONTACTS = 10;
const blank: ContactValues = { name: "", relationship: "", phone: "" };

/** Create (no `household`) or edit a household and its contacts. */
export default function HouseholdForm({
  household,
  bases,
  onSuccess,
  onCancel,
}: {
  household?: HouseholdFormRecord;
  bases: { id: string; name: string }[];
  onSuccess: (id: string) => void;
  onCancel?: () => void;
}) {
  const user = useSession().data?.user;
  const isSuperadmin = user?.role === "SUPERADMIN";
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const contacts = household?.contacts ?? [];
  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    defaultValues: {
      name: household?.name ?? "",
      address: household?.address ?? "",
      baseId: household ? (household.baseId ?? "") : isSuperadmin ? "" : (user?.baseId ?? ""),
      contacts: contacts.length ? contacts.map((c) => ({ name: c.name, relationship: c.relationship ?? "", phone: c.phone ?? "" })) : household ? [] : [blank],
      primary: String(Math.max(0, contacts.findIndex((c) => c.isPrimary))),
    },
  });
  const { fields, append, remove } = useFieldArray({ control, name: "contacts" });
  const values = watch("contacts");
  const primary = Number(watch("primary"));

  const removeContact = (index: number) => {
    remove(index);
    // Keep the primary pointing at the same person; if that person went, use the first.
    if (index === primary) setValue("primary", "0");
    else if (index < primary) setValue("primary", String(primary - 1));
  };

  const onSubmit = async (data: FormValues) => {
    setSaving(true);
    try {
      const res = await fetch(household ? `/api/households/${household.id}` : "/api/households", {
        method: household ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.name,
          address: data.address,
          baseId: data.baseId || null,
          contacts: data.contacts
            .map((c, i) => ({ ...c, isPrimary: i === Number(data.primary) }))
            // A row left completely empty is simply ignored.
            .filter((c) => c.name.trim() || c.phone.trim() || c.relationship),
        }),
      });
      if (!res.ok) {
        const { message, fieldErrors } = await readApiError(res, "Couldn't save the household");
        const shown = applyFieldErrors(setError, fieldErrors, ["name", "address", "baseId"]);
        toast.error(shown ?? fieldErrors.contacts?.[0] ?? message);
        return;
      }
      const saved = await res.json();
      toast.success(household ? "Household updated" : "Household created");
      onSuccess(saved.id);
    } catch {
      toast.error("Couldn't reach the server. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <FormBody>
        <FormSection title="Household">
          <Input
            label="Name"
            isRequired
            placeholder="e.g. Adeyemi family"
            error={errors.name?.message}
            {...register("name", { validate: (v) => !!v.trim() || "Name is required" })}
          />
          <Select label="Base" error={errors.baseId?.message} {...register("baseId")}>
            {isSuperadmin && <option value="">No base (shared by all)</option>}
            {bases.map((base) => (
              <option key={base.id} value={base.id}>
                {base.name}
              </option>
            ))}
          </Select>
          <Input label="Address" wrapperClassName="md:col-span-2" error={errors.address?.message} {...register("address")} />
        </FormSection>

        <FormSection title="Contacts" description="Parents or guardians to call. These show on each lieutenant's profile." columns={1}>
          {fields.map((field, i) => (
            <div key={field.id} role="group" aria-label={`Contact ${i + 1}`} className="rounded-xl border border-neutral-200 p-4">
              <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
                <Input
                  label="Name"
                  wrapperClassName="sm:col-span-2"
                  autoComplete="off"
                  error={errors.contacts?.[i]?.name?.message}
                  {...register(`contacts.${i}.name`, {
                    validate: (v, all) => {
                      const c = all.contacts[i];
                      return !!v.trim() || (!c?.phone?.trim() && !c?.relationship) || "Add a name for this contact";
                    },
                  })}
                />
                <Select label="Relationship" {...register(`contacts.${i}.relationship`)}>
                  <option value="">Select</option>
                  {RELATIONSHIPS.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </Select>
                <PhoneInput label="Phone" autoComplete="off" {...register(`contacts.${i}.phone`)} />
              </div>
              <div className="mt-3 flex items-center justify-between gap-3">
                <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-neutral-700 md:min-h-0">
                  <input type="radio" name="primary-contact" checked={primary === i} onChange={() => setValue("primary", String(i))} className="h-4 w-4 accent-accent-500" />
                  Primary contact
                </label>
                <Button type="button" variant="ghost" size="sm" onClick={() => removeContact(i)} leftIcon={<TrashIcon className="h-4 w-4" />} aria-label={`Remove ${values?.[i]?.name || `contact ${i + 1}`}`}>
                  Remove
                </Button>
              </div>
            </div>
          ))}
          {fields.length < MAX_CONTACTS && (
            <div>
              <Button type="button" variant="secondary" size="sm" onClick={() => append(blank)} leftIcon={<PlusIcon className="h-4 w-4" />}>
                Add contact
              </Button>
            </div>
          )}
        </FormSection>
      </FormBody>
      <FormActions sticky onCancel={onCancel} isSubmitting={saving} submitLabel={household ? "Save changes" : "Create household"} submittingLabel="Saving…" />
    </form>
  );
}
