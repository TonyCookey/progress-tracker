"use client";

import { useSession } from "next-auth/react";
import { readApiError } from "@/lib/apiErrors";
import { isManager } from "@/lib/roles";
import { useForm } from "react-hook-form";
import GroupMultiSelect, { GroupLite } from "@/components/activities/GroupMultiSelect";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useSyncSelectValue } from "@/lib/hooks/useSyncSelectValue";
import Card from "@/components/ui/Card";
import Input from "@/components/ui/Input";
import Textarea from "@/components/ui/Textarea";
import UiSelect from "@/components/ui/Select";
import Button from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";

type Option = { id: string; name: string };
type RefDataOption = { id: string; key: string; label: string };
type Group = { id: string; type: "PLATOON" | "SQUAD" };
type Activity = {
  id: string;
  name: string;
  description?: string | null;
  date: string;
  type: string;
  baseId?: string | null;
  isCrossBase?: boolean;
  groups?: Group[];
};

export default function EditActivityForm({ activity }: { activity: Activity }) {
  const platoonIds = activity.groups?.filter((g) => g.type === "PLATOON").map((g) => g.id) ?? [];
  const squadIds = activity.groups?.filter((g) => g.type === "SQUAD").map((g) => g.id) ?? [];

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { isSubmitting, errors },
  } = useForm({
    defaultValues: {
      name: activity.name,
      description: activity.description ?? "",
      date: activity.date ? new Date(activity.date).toISOString().slice(0, 10) : "",
      type: activity.type,
      baseId: activity.isCrossBase ? "cross-base" : (activity.baseId ?? ""),
      platoonIds,
      squadIds,
    },
  });
  const selectedBaseId = watch("baseId");
  const router = useRouter();
  const toast = useToast();

  const [bases, setBases] = useState<Option[]>([]);
  const [platoons, setPlatoons] = useState<GroupLite[]>([]);
  const [squads, setSquads] = useState<GroupLite[]>([]);
  const [activityTypes, setActivityTypes] = useState<RefDataOption[]>([]);

  useEffect(() => {
    const fetchBases = async () => {
      const res = await fetch("/api/bases");
      setBases(await res.json());
    };
    const fetchSquads = async () => {
      const res = await fetch("/api/groups?type=SQUAD");
      setSquads(await res.json());
    };
    const fetchPlatoons = async () => {
      const res = await fetch("/api/groups?type=PLATOON");
      setPlatoons(await res.json());
    };
    const fetchActivityTypes = async () => {
      const res = await fetch("/api/refdata?category=activity_type&includeInactive=true");
      if (!res.ok) return;
      setActivityTypes(await res.json());
    };

    fetchBases();
    fetchSquads();
    fetchPlatoons();
    fetchActivityTypes();
  }, []);

  useSyncSelectValue(bases, setValue, "baseId", activity.isCrossBase ? "cross-base" : (activity.baseId ?? ""));
  useSyncSelectValue(activityTypes, setValue, "type", activity.type);

  // Everyone but SUPERADMIN works in their own base; leaders must pick one of their groups.
  const user = useSession().data?.user;
  const isSuperAdmin = user?.role === "SUPERADMIN";
  const visibleBases = isSuperAdmin ? bases : bases.filter((b) => b.id === user?.baseId);
  const groupsRequired = !!user && !isManager(user.role);

  const onSubmit = async (data: any) => {
    try {
      if (data.baseId === "cross-base") {
        data.baseId = null;
        data.isCrossBase = true;
      }
      const res = await fetch(`/api/activities/${activity.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        console.error("Failed to update activity", res.statusText);
        toast.error((await readApiError(res, "Failed to update activity")).message);
        return;
      }
      toast.success("Activity updated successfully");
      setTimeout(() => router.push(`/dashboard/activities/${activity.id}`), 800);
    } catch (error) {
      console.error("Failed to update activity:", error);
      toast.error("Failed to update activity");
    }
  };

  return (
    <Card>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <h1 className="text-lg font-semibold">Edit Activity</h1>
        <Input id="name" label="Title" {...register("name", { required: true })} error={errors.name && "Title is required."} />

        <Textarea id="description" label="Description" {...register("description")} rows={3} />

        <Input id="date" type="date" label="Date" {...register("date", { required: true })} error={errors.date && "Date is required."} />

        <UiSelect id="type" label="Type" {...register("type", { required: true })} error={errors.type && "Please select a type."}>
          <option value="" disabled>
            Select a type
          </option>
          {activityTypes.map((t) => (
            <option key={t.id} value={t.key}>
              {t.label}
            </option>
          ))}
        </UiSelect>

        <UiSelect id="baseId" label="Base" {...register("baseId")}>
          <option value="">Select a Base</option>
          {isSuperAdmin && <option value="cross-base">Cross Base</option>}
          {visibleBases.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </UiSelect>

        <GroupMultiSelect
          id="platoonIds"
          label={groupsRequired ? "Platoons" : "Platoons (optional)"}
          groups={platoons}
          baseId={selectedBaseId ?? ""}
          value={watch("platoonIds")}
          onChange={(ids) => setValue("platoonIds", ids)}
        />

        <GroupMultiSelect
          id="squadIds"
          label={groupsRequired ? "Squads" : "Squads (optional)"}
          hint={groupsRequired ? "Choose at least one of your platoons or squads." : "Leave both empty if the activity is open to every teen in the base. Attendance and turnout only expect members of the selected groups."}
          groups={squads}
          baseId={selectedBaseId ?? ""}
          value={watch("squadIds")}
          onChange={(ids) => setValue("squadIds", ids)}
        />

        <div className="flex justify-end pt-2">
          <Button type="submit" disabled={isSubmitting} isLoading={isSubmitting}>
            {isSubmitting ? "Updating..." : "Update Activity"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
