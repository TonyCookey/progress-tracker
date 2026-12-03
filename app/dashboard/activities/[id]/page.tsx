"use client";

import { isManager } from "@/lib/roles";
import { formatDate } from "@/lib/formatDate";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import Card from "@/components/ui/Card";
import ActionMenu from "@/components/ui/ActionMenu";
import BackLink from "@/components/ui/BackLink";
import Badge from "@/components/ui/Badge";
import LinkButton from "@/components/ui/LinkButton";
import LoadFailed from "@/components/ui/LoadFailed";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import { TrashIcon } from "@heroicons/react/24/outline";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import AttendanceRegister, { type RegisterSummary } from "@/components/activities/AttendanceRegister";
import RecordOfferingForm from "@/components/offerings/RecordOfferingForm";
import { formatMoney } from "@/lib/formatMoney";

type ActivityOffering = { id: string; amount: string | number; type: string | null; service: string; notes: string | null };

const NOT_FOUND = "This activity doesn't exist or isn't one of yours.";

export default function ActivityDetailsPage({ params }: { params: { id: string } }) {
  const toast = useToast();
  const router = useRouter();
  const { data: session } = useSession();
  const [activity, setActivity] = useState<any>(null);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [recordingOffering, setRecordingOffering] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [summary, setSummary] = useState<RegisterSummary>({ present: 0, total: 0, recorded: false, loaded: false });
  const onSummary = useCallback((s: RegisterSummary) => setSummary(s), []);

  const loadActivity = useCallback(() => {
    fetch(`/api/activities/${params.id}`)
      .then(async (res) => {
        if (!res.ok) {
          setLoadError(res.status === 404 ? NOT_FOUND : "Couldn't load this activity.");
          return;
        }
        setLoadError(null);
        setActivity(await res.json());
      })
      .catch(() => setLoadError("Couldn't load this activity."));
  }, [params.id]);

  useEffect(() => {
    loadActivity();
  }, [loadActivity]);

  // Decided by the server (lib/access.ts), so buttons match what the API will accept.
  const can = activity?.permissions ?? {};
  const readOnly = !can.mark;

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

  const offerings: ActivityOffering[] = activity?.offerings ?? [];
  const typeLabel = (t: string | null) => (t === "Online" ? "Transfer" : t ?? "Unspecified");

  if (loadError) return <LoadFailed message={loadError} backHref="/dashboard/activities" backLabel="Activities" onRetry={loadError === NOT_FOUND ? undefined : loadActivity} />;
  if (!activity) return <LoadingSpinner />;

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <BackLink href="/dashboard/activities">Activities</BackLink>
        <div className="flex items-center gap-2">
          {can.edit && (
            <LinkButton size="sm" variant="secondary" href={`/dashboard/activities/${params.id}/edit`}>
              Edit
            </LinkButton>
          )}
          {can.remove && <ActionMenu items={[{ label: "Delete activity", icon: TrashIcon, tone: "danger", onClick: () => setConfirmDelete(true) }]} />}
        </div>
      </div>
      <div className="flex flex-col md:flex-row gap-4 md:gap-8 mb-6 md:mb-8">
        <Card className="space-y-4 flex-1 min-w-0">
          <div>
            <h1 className="break-words text-2xl font-extrabold text-neutral-900">{activity.name}</h1>
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge tone="accent">{activity.type}</Badge>
              <Badge tone="neutral">{activity.isCrossBase ? "Cross base" : (activity.base?.name ?? "No base")}</Badge>
            </div>
          </div>
          {activity.description && <p className="text-sm text-neutral-600">{activity.description}</p>}
          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-neutral-500">Date</dt>
              <dd className="font-medium text-neutral-900">{formatDate(activity.date)}</dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500">For</dt>
              <dd className="font-medium text-neutral-900">
                {activity.groups?.length
                  ? activity.groups.map((g: { name: string; type: string }) => `${g.name} (${g.type === "PLATOON" ? "platoon" : "squad"})`).join(", ")
                  : "Everyone in the base"}
              </dd>
            </div>
          </dl>
        </Card>
        <Card className="flex-1 h-fit">
          <h3 className="text-lg font-semibold mb-4">Attendance so far</h3>
          {!summary.loaded ? (
            <p className="text-sm text-neutral-400">Loading…</p>
          ) : (
            <div className="space-y-2 text-base">
              <div>
                <span className="text-neutral-500">Lieutenants on the register:</span>
                <span className="ml-2 font-bold text-accent-700 tabular-nums">{summary.total}</span>
              </div>
              {summary.recorded ? (
                <>
                  <div>
                    <span className="text-neutral-500">Present:</span>
                    <span className="ml-2 font-bold text-success-700 tabular-nums">{summary.present}</span>
                  </div>
                  <div>
                    <span className="text-neutral-500">Absent:</span>
                    <span className="ml-2 font-bold text-danger-700 tabular-nums">{summary.total - summary.present}</span>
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

      {/* S17: what was given at this activity (Offering.activityId). */}
      {isManager(session?.user?.role) && (
        <Card id="offerings" className="mb-6 md:mb-8">
          <div className="flex items-start justify-between gap-4 mb-3">
            <div>
              <h3 className="text-lg font-semibold">Offerings</h3>
              {activity && (
                <p className="text-sm text-neutral-500">
                  Total: <span className="font-bold text-success-700 tabular-nums">{formatMoney(Number(activity.offeringsTotal ?? 0))}</span>
                </p>
              )}
            </div>
            {can.offerings && (
              <Button size="sm" onClick={() => setRecordingOffering(true)}>
                Record offering
              </Button>
            )}
          </div>
          {!activity ? (
            <p className="text-sm text-neutral-400">Loading…</p>
          ) : offerings.length === 0 ? (
            <p className="text-sm text-neutral-500">No offerings recorded for this activity yet.</p>
          ) : (
            <ul className="divide-y divide-neutral-100">
              {offerings.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-4 py-2 text-sm">
                  <div className="min-w-0">
                    <span className="font-medium text-neutral-800">{typeLabel(o.type)}</span>
                    {o.notes && <span className="block text-xs text-neutral-500 truncate">{o.notes}</span>}
                  </div>
                  <span className="font-semibold tabular-nums text-success-700 shrink-0">{formatMoney(Number(o.amount))}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <Card id="register" className="p-4 sm:p-6">
        <h3 className="text-lg font-semibold mb-3">{readOnly ? "Attendance" : "Take attendance"}</h3>
        <AttendanceRegister key={String(readOnly)} activityId={params.id} readOnly={readOnly} onSummary={onSummary} />
      </Card>

      <Modal isOpen={recordingOffering} onClose={() => setRecordingOffering(false)} title="Record offering" size="md">
        {activity && (
          <RecordOfferingForm
            activity={activity}
            onCancel={() => setRecordingOffering(false)}
            onSaved={() => {
              setRecordingOffering(false);
              loadActivity();
            }}
          />
        )}
      </Modal>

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
