"use client";

import { useSession } from "next-auth/react";
import AddMembersModal from "@/components/groups/AddMembersModal";
import { isManager } from "@/lib/roles";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import { formatDate, formatDateUTC } from "@/lib/formatDate";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import EditGroupModal from "@/components/groups/EditGroupModal";
import LineTrendChart from "@/components/charts/LineTrendChart";
import StatTile from "@/components/charts/StatTile";
import Card from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";
import Avatar from "@/components/ui/Avatar";
import ActionMenu from "@/components/ui/ActionMenu";
import BackLink from "@/components/ui/BackLink";
import LoadFailed from "@/components/ui/LoadFailed";
import { TrashIcon } from "@heroicons/react/24/outline";
import { useToast } from "@/components/ui/Toast";
import { useConfirm } from "@/components/ui/ConfirmDialog";

type AttendanceTrendPoint = { activityId: string; activityName: string; date: string; rate: number | null };

type Platoon = {
  id: string;
  name: string;
  description: string | null;
  baseId?: string;
  leaderId?: string;
  base: { id: string; name: string } | null;
  leader: { id: string; name: string; email: string } | null;
  support?: { user: { id: string; name: string } }[] | null;
  activities: { id: string; name: string; date: string }[] | null;
  teens: { id: string; name: string }[] | null;
  attendanceTrend: AttendanceTrendPoint[];
};

export default function PlatoonDetailsPage() {
  const { id } = useParams();
  const router = useRouter();
  const role = useSession().data?.user?.role;
  const toast = useToast();
  const [confirm, confirmDialog] = useConfirm();
  const [platoon, setPlatoon] = useState(null as Platoon | null);
  const [failed, setFailed] = useState<"missing" | "error" | null>(null);

  async function fetchPlatoon() {
    const res = await fetch(`/api/groups/${id}`, { cache: "no-store" });
    if (!res.ok) return setFailed(res.status === 404 ? "missing" : "error");
    const data = await res.json();
    if (!data) {
      console.error("No data found");
      return;
    }

    setPlatoon({
      ...data,
      baseId: data.base?.id,
      leaderId: data.leader?.id,
      supportIds: data.support?.map((s: any) => s.user.id) ?? [],
    });
  }

  useEffect(() => {
    fetchPlatoon();
  }, [id]);

  const handleDelete = async () => {
    if (!platoon) return;
    const ok = await confirm({ title: "Delete this platoon?", description: "It will be archived and kept in past reports. A platoon that still has active lieutenants can't be deleted - move them first.", confirmLabel: "Delete", tone: "danger" });
    if (!ok) return;

    const res = await fetch(`/api/groups/${platoon.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      toast.error(data.error || "Failed to delete platoon");
      return;
    }
    toast.success("Platoon deleted successfully");
    setTimeout(() => router.push("/dashboard/platoons"), 800);
  };

  if (!platoon && failed)
    return (
      <LoadFailed
        message={failed === "missing" ? "This platoon doesn't exist or isn't one of yours." : "Couldn't load this platoon."}
        backHref="/dashboard/platoons"
        backLabel="Platoons"
        onRetry={failed === "error" ? fetchPlatoon : undefined}
      />
    );
  if (!platoon) return <LoadingSpinner />;

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <BackLink href="/dashboard/platoons">Platoons</BackLink>
        <div className="flex items-center gap-2">
          {isManager(role) && <EditGroupModal group={{ ...platoon, type: "PLATOON" }} onSuccess={fetchPlatoon} />}
          {role === "SUPERADMIN" && <ActionMenu items={[{ label: "Delete platoon", icon: TrashIcon, tone: "danger", onClick: handleDelete }]} />}
        </div>
      </div>

      <Card className="mb-6">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-extrabold text-neutral-900">{platoon.name}</h1>
          <Badge tone="accent">{platoon.base?.name ?? "No base"}</Badge>
        </div>
        {platoon.description && <p className="mt-1 text-sm text-neutral-600">{platoon.description}</p>}
        <dl className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-neutral-500">General in charge</dt>
            <dd className="mt-1 text-sm font-medium text-neutral-900">
              {platoon.leader ? (
                <Link href={`/dashboard/generals/${platoon.leader.id}`} className="inline-flex items-center gap-2 hover:underline">
                  <Avatar name={platoon.leader.name} size="sm" /> {platoon.leader.name}
                </Link>
              ) : (
                "Nobody yet"
              )}
            </dd>
          </div>
          {!!platoon.support?.length && (
            <div>
              <dt className="text-xs text-neutral-500">Supporting generals</dt>
              <dd className="mt-1 text-sm text-neutral-900">{platoon.support.map((s) => s.user.name).join(", ")}</dd>
            </div>
          )}
        </dl>
      </Card>

      {/* Attendance Trend */}
      {(() => {
        // Activities with no ActivityParticipation rows yet (attendance never taken)
        // report rate: null - exclude them rather than counting as 0%, which would
        // understate real attendance.
        const recordedTrend = platoon.attendanceTrend.filter((p) => p.rate !== null);
        return (
          <Card className="mb-8">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">Attendance Trend</h2>
              <StatTile
                label="Average Attendance"
                value={recordedTrend.length ? `${Math.round(recordedTrend.reduce((sum, p) => sum + p.rate!, 0) / recordedTrend.length)}%` : "N/A"}
              />
            </div>
            {recordedTrend.length ? (
              <LineTrendChart
                title="Platoon Attendance Over Time"
                labels={recordedTrend.map((p) => formatDateUTC(p.date, { month: "short", day: "numeric" }))}
                series={[{ name: "Attendance Rate", data: recordedTrend.map((p) => p.rate!) }]}
                formatValue={(n) => `${n}%`}
              />
            ) : (
              <p className="text-neutral-500">No attendance data yet.</p>
            )}
          </Card>
        );
      })()}

      {/* Main Content: Teens & Activities Side by Side */}
      <div className="flex flex-col md:flex-row gap-8">
        {/* Teens List Card */}
        <Card className="flex-1 mb-8 md:mb-0">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold">Lieutenants</h2>
            <Badge tone="accent">
              {platoon.teens?.length ?? 0} Teen{platoon.teens?.length === 1 ? "" : "s"}
            </Badge>
          </div>
          <div className="mb-3">
            <AddMembersModal endpoint={`/api/groups/${platoon.id}/members`} name={platoon.name} kind="platoon" onAdded={fetchPlatoon} />
          </div>
          {platoon.teens?.length ? (
            <ul className="divide-y divide-neutral-200">
              {platoon.teens.map((teen: any) => (
                <Link href={`/dashboard/lieutenants/${teen.id}`} key={teen.id} className="block hover:bg-accent-50 rounded-lg px-1">
                  <li className="flex items-center gap-4 py-3">
                    <Avatar name={teen.name ?? "?"} size="sm" />
                    <div>
                      <p className="font-medium text-neutral-900 text-sm">{teen.name}</p>
                    </div>
                  </li>
                </Link>
              ))}
            </ul>
          ) : (
            <p className="text-neutral-500">Nobody has been added yet.</p>
          )}
        </Card>

        {/* Activities Card */}
        <Card className="flex-1">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold">Activities</h2>
            <Badge tone="accent">
              {platoon.activities?.length ?? 0} Activit{platoon.activities?.length === 1 ? "y" : "ies"}
            </Badge>
          </div>
          {platoon.activities?.length ? (
            <ul className="divide-y divide-neutral-200">
              {platoon.activities
                .slice()
                .reverse()
                .map((activity: any) => (
                <Link href={`/dashboard/activities/${activity.id}`} key={activity.id} className="block hover:bg-accent-50 rounded-lg px-1">
                  <li key={activity.id} className="py-3">
                    <div className="flex flex-col">
                      <span className="font-semibold text-neutral-900">{activity.name}</span>
                      <span className="text-xs text-neutral-500">{formatDate(activity.date)}</span>
                    </div>
                  </li>
                </Link>
              ))}
            </ul>
          ) : (
            <p className="text-neutral-500">No activities yet.</p>
          )}
        </Card>
      </div>
      {confirmDialog}
    </div>
  );
}
