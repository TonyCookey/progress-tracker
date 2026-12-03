"use client";

import { useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import { Controller, UseFormReturn } from "react-hook-form";
import Select from "react-select";
import Input, { PhoneInput } from "@/components/ui/Input";
import UISelect, { selectStyles } from "@/components/ui/Select";
import { FieldLabel } from "@/components/ui/Field";
import type { HouseholdContact } from "@/components/households/HouseholdForm";
import { FormSection } from "@/components/ui/Form";

/**
 * Field values shared by the create and edit teen forms. `platoon` is the form-only name:
 * the create route expects it as `groupId`, the update route as `platoonId` (AGENT.md §9) -
 * each form maps it when building the request body.
 */
export type TeenFormValues = {
  name: string;
  gender: string;
  dateOfBirth: string;
  rank: string;
  baseId: string;
  platoon: string;
  squadIds: string[];
  householdId: string;
  phone: string;
  address: string;
  school: string;
  guardianName: string;
  guardianPhone: string;
  dateJoined: string;
  status: string;
};

export const TEEN_FORM_FIELDS = [
  "name", "gender", "dateOfBirth", "rank", "baseId", "platoon", "squadIds", "householdId",
  "phone", "address", "school", "guardianName", "guardianPhone", "dateJoined", "status",
] as const;

type Option = { id: string; name: string };
type BaseOption = Option & { baseId: string | null };
type HouseholdOption = BaseOption & { contacts?: HouseholdContact[] };

/** Options a teen in `baseId` may pick: their own base's, plus base-less (shared) households. */
export const forBase = <T extends BaseOption>(list: T[], baseId?: string | null) => (baseId ? list.filter((o) => !o.baseId || o.baseId === baseId) : []);

/** Loads the select options both teen forms need. */
export function useTeenFormOptions() {
  const [bases, setBases] = useState<Option[]>([]);
  const [squads, setSquads] = useState<BaseOption[]>([]);
  const [platoons, setPlatoons] = useState<BaseOption[]>([]);
  const [households, setHouseholds] = useState<HouseholdOption[]>([]);

  useEffect(() => {
    const load = (url: string, set: (v: any[]) => void) =>
      fetch(url)
        .then((res) => (res.ok ? res.json() : []))
        .then((data) => set(Array.isArray(data) ? data : []))
        .catch(() => set([]));
    load("/api/bases", setBases);
    load("/api/groups?type=SQUAD", setSquads);
    load("/api/groups?type=PLATOON", setPlatoons);
    load("/api/households", setHouseholds);
  }, []);

  return { bases, squads, platoons, households };
}

const req = (label: string) => ({ required: `${label} is required` });

export default function LieutenantFormFields({
  form,
  options,
  statusOptions,
  photo,
}: {
  form: UseFormReturn<TeenFormValues>;
  options: ReturnType<typeof useTeenFormOptions>;
  statusOptions: { value: string; label: string }[];
  /** Photo picker (and current photo) rendered in its own section. */
  photo: React.ReactNode;
}) {
  const {
    register,
    control,
    watch,
    getValues,
    setValue,
    formState: { errors },
  } = form;
  const user = useSession().data?.user;
  const bases = user?.role === "SUPERADMIN" ? options.bases : options.bases.filter((b) => b.id === user?.baseId);
  const baseId = watch("baseId");
  const platoons = forBase(options.platoons, baseId);
  const households = forBase(options.households, baseId);
  const contacts = options.households.find((h) => h.id === watch("householdId"))?.contacts ?? [];
  const squadOptions = forBase(options.squads, baseId).map((s) => ({ value: s.id, label: s.name }));

  return (
    <>
      <FormSection title="Personal details">
        <Input label="Full name" isRequired autoComplete="off" error={errors.name?.message} {...register("name", req("Name"))} />
        <UISelect label="Gender" isRequired error={errors.gender?.message} {...register("gender", req("Gender"))}>
          <option value="Male">Male</option>
          <option value="Female">Female</option>
        </UISelect>
        <Input label="Date of birth" type="date" isRequired error={errors.dateOfBirth?.message} {...register("dateOfBirth", req("Date of birth"))} />
        <Input label="School" {...register("school")} error={errors.school?.message} />
      </FormSection>

      <FormSection title="Assignment" description="Which base, platoon and squads this teen belongs to.">
        <UISelect label="Base" isRequired error={errors.baseId?.message} {...register("baseId", {
            ...req("Base"),
            // Drop picks that don't belong to the new base.
            onChange: (e) => {
              const has = (list: BaseOption[], id: string) => forBase(list, e.target.value).some((o) => o.id === id);
              const { platoon, squadIds, householdId } = getValues();
              if (platoon && !has(options.platoons, platoon)) setValue("platoon", "");
              if (householdId && !has(options.households, householdId)) setValue("householdId", "");
              setValue("squadIds", (squadIds ?? []).filter((id) => has(options.squads, id)));
            },
          })}>
          <option value="">Select a base</option>
          {bases.map((base) => (
            <option key={base.id} value={base.id}>
              {base.name}
            </option>
          ))}
        </UISelect>
        <UISelect label="Rank" isRequired error={errors.rank?.message} {...register("rank", req("Rank"))}>
          <option value="LIEUTENANT">Lieutenant</option>
          <option value="CAPTAIN">Captain</option>
        </UISelect>
        <UISelect label="Platoon" disabled={!baseId} error={errors.platoon?.message} {...register("platoon")}>
          <option value="">{baseId ? "No platoon yet" : "Choose a base first"}</option>
          {platoons.map((platoon) => (
            <option key={platoon.id} value={platoon.id}>
              {platoon.name}
            </option>
          ))}
        </UISelect>
        <div className="min-w-0">
          <FieldLabel htmlFor="squadIds">Squads</FieldLabel>
          <Controller
            name="squadIds"
            control={control}
            render={({ field }) => (
              <Select<{ value: string; label: string }, true>
                inputId="squadIds"
                isMulti
                isDisabled={!baseId}
                options={squadOptions}
                classNamePrefix="react-select"
                styles={selectStyles}
                value={squadOptions.filter((opt) => field.value?.includes(opt.value))}
                onChange={(selected) => field.onChange(selected.map((opt) => opt.value))}
                onBlur={field.onBlur}
                placeholder={baseId ? "None" : "Choose a base first"}
                noOptionsMessage={() => "No squads in this base"}
              />
            )}
          />
          {errors.squadIds?.message && <p className="mt-1 text-xs text-danger-500">{errors.squadIds.message}</p>}
        </div>
        <UISelect label="Household" disabled={!baseId} hint="Siblings in the same household are linked on the profile." error={errors.householdId?.message} {...register("householdId")}>
          <option value="">No household</option>
          {households.map((household) => (
            <option key={household.id} value={household.id}>
              {household.name}
            </option>
          ))}
        </UISelect>
        <UISelect label="Status" error={errors.status?.message} {...register("status")}>
          {statusOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </UISelect>
        <Input label="Date joined" type="date" hint="Defaults to today when left empty." error={errors.dateJoined?.message} {...register("dateJoined")} />
      </FormSection>

      <FormSection title={contacts.length ? "Contact" : "Contact & guardian"}>
        <PhoneInput label="Phone" error={errors.phone?.message} {...register("phone")} />
        <Input label="Address" autoComplete="street-address" error={errors.address?.message} {...register("address")} />
        {contacts.length ? (
          <p className="rounded-lg bg-neutral-50 px-3 py-2 text-sm text-neutral-600 md:col-span-2">
            Household contacts: {contacts.map((c) => (c.relationship ? `${c.name} (${c.relationship})` : c.name)).join(", ")}. Change them on the household page.
          </p>
        ) : (
          <>
            <Input label="Guardian name" error={errors.guardianName?.message} {...register("guardianName")} />
            <PhoneInput label="Guardian phone" error={errors.guardianPhone?.message} {...register("guardianPhone")} />
          </>
        )}
      </FormSection>

      <FormSection title="Photo" columns={1}>
        {photo}
      </FormSection>
    </>
  );
}
