"use client";

import { formatDate } from "@/lib/formatDate";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import Card from "@/components/ui/Card";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import AttendanceRegister, { type RegisterSummary } from "@/components/activities/AttendanceRegister";

export default function ActivityDetailsPage({ params }: { params: { id: string } }) {
  const toast = useToast();
  const router = useRouter();
  const { data: session } = useSession();
  const [activity, setActivity] = useState<any>(null);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [summary, setSummary] = useState<RegisterSummary>({ present: 0, total: 0, recorded: false, loaded: false });
  const onSummary = useCallback((s: RegisterSummary) => setSummary(s), []);

  useEffect(() => {
    fetch(`/api/activities/${params.id}`)
      .then((res) => res.json())
      .then(setActivity);
  }, [params.id]);

  // Same rule the participation PUT enforces (assertBaseAccess): leaders mark their own
  // base's and cross-base activities; with cross-base reads on they can only view others.
  const user = session?.user;
  const readOnly =
    !!activity && !!user && user.role !== "SUPERADMIN" && !activity.isCrossBase && activity.baseId !== user.baseId;

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const res = await fetch(`/api/activities/${params.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toast.error(data.error ?? "Failed to delete activity");
        return;
      }
      setConfirmDelete(false);
      toast.success("Activity deleted");
      setTimeout(() => router.push("/dashboard/activities"), 800);
    } catch (err) {
      toast.error("Failed to delete activity");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto py-4 md:py-10 px-4">
      <div className="flex flex-col md:flex-row gap-4 md:gap-8 mb-6 md:mb-8">
        <Card className="space-y-4 flex-1 min-w-0">
          <div className="flex items-start justify-between gap-4">
            <h2 className="text-xl md:text-2xl font-bold mb-2 text-accent-700 break-words min-w-0">{activity?.name}</h2>
            {!readOnly && (
              <div className="flex gap-2 shrink-0">
                <Button size="sm" variant="secondary" onClick={() => router.push(`/dashboard/activities/${params.id}/edit`)}>
                  Edit
                </Button>
                <Button size="sm" variant="danger" onClick={() => setConfirmDelete(true)}>
                  Delete
                </Button>
              </div>
            )}
          </div>
          <p>{activity?.description}</p>
          <p>Date: {formatDate(activity?.date)}</p>
          <p>Base: {activity?.isCrossBase ? "Cross base" : activity?.base?.name || "N/A"}</p>
          <p>
            For:{" "}
            {activity?.groups?.length
              ? activity.groups.map((g: { name: string; type: string }) => `${g.name} (${g.type === "PLATOON" ? "platoon" : "squad"})`).join(", ")
              : "Everyone in the base"}
          </p>
        </Card>
        <Card className="flex-1 h-fit">
          <h3 className="text-lg font-semibold mb-4">Activity Stats</h3>
          {!summary.loaded ? (
            <p className="text-sm text-neutral-400">Loading…</p>
          ) : (
            <div className="space-y-2 text-base">
              <div>
                <span className="text-neutral-500">Teens on the register:</span>
                <span className="ml-2 font-bold text-accent-700 tabular-nums">{summary.total}</span>
              </div>
              {summary.recorded ? (
                <>
                  <div>
                    <span className="text-neutral-500">Present:</span>
                    <span className="ml-2 font-bold text-green-600 tabular-nums">{summary.present}</span>
                  </div>
                  <div>
                    <span className="text-neutral-500">Absent:</span>
                    <span className="ml-2 font-bold text-red-600 tabular-nums">{summary.total - summary.present}</span>
                  </div>
                </>
              ) : (
                // No participation rows at all - same "not recorded" state analytics use (#13).
                <div>
                  <span className="text-neutral-500">Attendance:</span>
                  <span className="ml-2 font-bold text-warning-700">Not recorded</span>
                  <p className="text-xs text-neutral-500 mt-1">Nobody has been marked yet, so this activity is left out of turnout figures.</p>
                </div>
              )}
            </div>
          )}
        </Card>
      </div>

      <Card id="register" className="p-4 sm:p-6">
        <h3 className="text-lg font-semibold mb-3">{readOnly ? "Attendance" : "Take attendance"}</h3>
        <AttendanceRegister activityId={params.id} readOnly={readOnly} onSummary={onSummary} />
      </Card>

      <Modal isOpen={confirmDelete} onClose={() => setConfirmDelete(false)} title="Delete this activity?" size="sm">
        <p className="text-sm text-neutral-600">Its attendance history will be preserved, but it will disappear from lists and analytics.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleDelete} isLoading={deleting}>
            Delete
          </Button>
        </div>
      </Modal>
    </div>
  );
}
