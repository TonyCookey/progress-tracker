"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useForm } from "react-hook-form";
import { isManager } from "@/lib/roles";
import { applyFieldErrors, readApiError } from "@/lib/apiErrors";
import { useBases } from "@/lib/hooks/useBases";
import { useSyncSelectValue } from "@/lib/hooks/useSyncSelectValue";
import GroupMultiSelect, { GroupLite } from "@/components/activities/GroupMultiSelect";
import BackLink from "@/components/ui/BackLink";
import Card from "@/components/ui/Card";
import Input from "@/components/ui/Input";
import PageHeader from "@/components/ui/PageHeader";
import Select from "@/components/ui/Select";
import Textarea from "@/components/ui/Textarea";
import { FormActions, FormBody, FormSection } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";

type Activity = {
  id: string;
  name: string;
  description?: string | null;
  date: string;
  type: string;
  baseId?: string | null;
  isCrossBase?: boolean;
  groups?: { id: string; type: "PLATOON" | "SQUAD" }[];
};

type FormValues = { name: string; description: string; date: string; type: string; baseId: string; platoonIds: string[]; squadIds: string[] };
const FIELDS = ["name", "description", "date", "type", "baseId", "platoonIds", "squadIds"] as const;

/** Create (no `activity`) or edit an activity. */
export default function ActivityForm({ activity }: { activity?: Activity }) {
  const router = useRouter();
  const toast = useToast();
  const user = useSession().data?.user;
  const { bases, isSuperAdmin, ownBaseId } = useBases();
  const [platoons, setPlatoons] = useState<GroupLite[]>([]);
  const [squads, setSquads] = useState<GroupLite[]>([]);
  const [types, setTypes] = useState<{ id: string; key: string; label: string; active?: boolean }[]>([]);
  // Leaders must pick one of their own groups; managers may leave it open to the whole base.
  const groupsRequired = !!user && !isManager(user.role);
  const idsOf = (type: "PLATOON" | "SQUAD") => activity?.groups?.filter((g) => g.type === type).map((g) => g.id) ?? [];
  const initialBase = activity ? (activity.isCrossBase ? "cross-base" : (activity.baseId ?? "")) : isSuperAdmin ? "" : ownBaseId;

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    defaultValues: {
      name: activity?.name ?? "",
      description: activity?.description ?? "",
      date: activity?.date?.slice(0, 10) ?? "",
      type: activity?.type ?? "",
      baseId: initialBase,
      platoonIds: idsOf("PLATOON"),
      squadIds: idsOf("SQUAD"),
    },
  });

  useEffect(() => {
    const load = (url: string, set: (v: any[]) => void) =>
      fetch(url)
        .then((res) => (res.ok ? res.json() : []))
        .then((v) => set(Array.isArray(v) ? v : []))
        .catch(() => {});
    load("/api/groups?type=PLATOON", setPlatoons);
    load("/api/groups?type=SQUAD", setSquads);
    load(`/api/refdata?category=activity_type${activity ? "&includeInactive=true" : ""}`, setTypes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useSyncSelectValue(bases, setValue, "baseId", initialBase);
  useSyncSelectValue(types, setValue, "type", activity?.type ?? "");

  const baseId = watch("baseId");
  const back = activity ? `/dashboard/activities/${activity.id}` : "/dashboard/activities";

  const onSubmit = async (data: FormValues) => {
    if (groupsRequired && !data.platoonIds.length && !data.squadIds.length) {
      setError("squadIds", { message: "Choose at least one of your platoons or squads" });
      return;
    }
    try {
      const crossBase = data.baseId === "cross-base";
      const res = await fetch(activity ? `/api/activities/${activity.id}` : "/api/activities", {
        method: activity ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, baseId: crossBase ? null : data.baseId, isCrossBase: crossBase }),
      });
      if (!res.ok) {
        const { message, fieldErrors } = await readApiError(res, "Couldn't save the activity");
        toast.error(applyFieldErrors(setError, fieldErrors, FIELDS, { groupIds: "squadIds" }) ? "Please fix the highlighted fields." : message);
        return;
      }
      const saved = await res.json();
      toast.success(activity ? "Changes saved" : "Activity created");
      router.push(`/dashboard/activities/${activity?.id ?? saved.id ?? ""}`);
    } catch {
      toast.error("Couldn't reach the server. Try again.");
    }
  };

  return (
    <div className="mx-auto max-w-3xl p-4 md:p-6">
      <div className="mb-3">
        <BackLink href={back}>{activity ? "Back to activity" : "Activities"}</BackLink>
      </div>
      <PageHeader title={activity ? "Edit activity" : "Create activity"} />
      <Card>
        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <FormBody>
            <FormSection title="Details">
              <Input label="Title" isRequired wrapperClassName="md:col-span-2" error={errors.name?.message} {...register("name", { validate: (v) => !!v.trim() || "Title is required" })} />
              <Select label="Type" isRequired error={errors.type?.message} {...register("type", { required: "Type is required" })}>
                <option value="">Select a type</option>
                {types.map((t) => (
                  <option key={t.id} value={t.key}>
                    {t.label}
                    {t.active === false ? " (inactive)" : ""}
                  </option>
                ))}
              </Select>
              <Input label="Date" type="date" isRequired error={errors.date?.message} {...register("date", { required: "Date is required" })} />
              <Textarea label="Description" rows={3} wrapperClassName="md:col-span-2" error={errors.description?.message} {...register("description")} />
            </FormSection>
            <FormSection
              title="Who it's for"
              description={groupsRequired ? "Choose at least one of your platoons or squads." : "Leave platoons and squads empty if it's open to everyone in the base. Attendance only expects the people it's for."}
            >
              <Select label="Base" isRequired wrapperClassName="md:col-span-2" error={errors.baseId?.message} {...register("baseId", { required: "Base is required" })}>
                <option value="">Select a base</option>
                {isSuperAdmin && <option value="cross-base">Cross base</option>}
                {bases.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
              <GroupMultiSelect id="platoonIds" label="Platoons" groups={platoons} baseId={baseId} value={watch("platoonIds")} onChange={(ids) => setValue("platoonIds", ids)} error={errors.platoonIds?.message} />
              <GroupMultiSelect id="squadIds" label="Squads" groups={squads} baseId={baseId} value={watch("squadIds")} onChange={(ids) => setValue("squadIds", ids)} error={errors.squadIds?.message} />
            </FormSection>
          </FormBody>
          <FormActions onCancel={() => router.push(back)} isSubmitting={isSubmitting} submitLabel={activity ? "Save changes" : "Create activity"} submittingLabel="Saving…" />
        </form>
      </Card>
    </div>
  );
}
