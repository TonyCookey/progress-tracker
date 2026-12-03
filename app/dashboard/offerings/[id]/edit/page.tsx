"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import RecordOfferingForm from "@/components/offerings/RecordOfferingForm";
import LoadFailed from "@/components/ui/LoadFailed";

export default function EditOfferingPage() {
  const { id } = useParams();
  const [offering, setOffering] = useState(null as any);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchOffering() {
      const res = await fetch(`/api/offerings/${id}`, { cache: "no-store" });
      if (!res.ok) {
        setError(res.status === 404 ? "Offering not found." : "Failed to load offering.");
        return;
      }
      setOffering(await res.json());
    }
    fetchOffering();
  }, [id]);

  if (error) return <LoadFailed message={error} backHref="/dashboard/offerings" backLabel="Offerings" />;
  if (!offering) return <LoadingSpinner />;
  return <RecordOfferingForm offering={offering} />;
}
