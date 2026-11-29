"use client";

import { useEffect, useState } from "react";
import LoadingSpinner from "../common/LoadingSpinner";
import Card from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";

export default function AccessPanel() {
  const toast = useToast();
  const [crossBaseReads, setCrossBaseReads] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/settings/access", { cache: "no-store" });
        if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
        const data = await res.json();
        setCrossBaseReads(!!data?.crossBaseReads);
      } catch (err) {
        toast.error(`Couldn't load access settings: ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = async () => {
    const next = !crossBaseReads;
    setSaving(true);
    try {
      const res = await fetch("/api/settings/access", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ crossBaseReads: next }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        toast.error(`Failed to save: ${data?.error ?? `${res.status} ${res.statusText}`}`);
        return;
      }
      setCrossBaseReads(next);
      toast.success(next ? "Leaders can now view other bases' records" : "Leaders now see only their own base");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <Card>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p id="cross-base-reads-label" className="text-sm font-semibold text-neutral-900">
            Leaders can view other bases&apos; records (read-only)
          </p>
          <p className="text-sm text-neutral-500 mt-1">
            When on, every leader can see all bases&apos; teen contact and guardian details, households, leader emails and
            birthdays. They still can only add or edit records for their own base. Superadmins always see everything.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={crossBaseReads}
          aria-labelledby="cross-base-reads-label"
          disabled={saving}
          onClick={toggle}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-400 disabled:opacity-50 ${
            crossBaseReads ? "bg-accent-500" : "bg-neutral-300"
          }`}
        >
          <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${crossBaseReads ? "translate-x-5" : "translate-x-0.5"}`} />
        </button>
      </div>
    </Card>
  );
}
