"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import ActivityForm from "@/components/activities/ActivityForm";
import LoadFailed from "@/components/ui/LoadFailed";

export default function EditActivityPage() {
  const { id } = useParams();
  const [activity, setActivity] = useState(null as any);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchActivity() {
      const res = await fetch(`/api/activities/${id}`, { cache: "no-store" });
      if (!res.ok) {
        setError(res.status === 404 ? "Activity not found." : "Failed to load activity.");
        return;
      }
      setActivity(await res.json());
    }
    fetchActivity();
  }, [id]);

  if (error) return <LoadFailed message={error} backHref="/dashboard/activities" backLabel="Activities" />;
  if (!activity) return <LoadingSpinner />;
  return <ActivityForm activity={activity} />;
}
