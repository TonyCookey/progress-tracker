"use client";

import { useSession } from "next-auth/react";
import AddMembersModal from "@/components/groups/AddMembersModal";
import { isManager } from "@/lib/roles";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import { formatDateUTC } from "@/lib/formatDate";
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

type Squad = {
  id: string;
  name: string;
  description: string | null;
  baseId?: string;
  leaderId?: string;
  base: { id: string; name: string } | null;
  leader: { id: string; name: string } | null;
  support?: { user: { id: string; name: string } }[] | null;
  activities: { id: string; name: string; date: string }[] | null;
  members: { id: string; teenId: string; teen: { id: string; name: string } }[] | null;
  attendanceTrend: AttendanceTrendPoint[];
};

export default function SquadDetailsPage() {
  const { id } = useParams();
  const router = useRouter();
  const role = useSession().data?.user?.role;
  const toast = useToast();
  const [confirm, confirmDialog] = useConfirm();
  const [squad, setSquad] = useState(null as Squad | null);
  const [failed, setFailed] = useState<"missing" | "error" | null>(null);

  async function fetchSquad() {
    const res = await fetch(`/api/groups/${id}`, { cache: "no-store" });
    if (!res.ok) return setFailed(res.status === 404 ? "missing" : "error");
    const data = await res.json();
    if (!data) {
      console.error("No data found");
      return;
    }

    setSquad({
      ...data,
      baseId: data.base?.id,
      leaderId: data.leader?.id,
      supportIds: data.support?.map((s: any) => s.user.id) ?? [],
    });
  }

  useEffect(() => {
    fetchSquad();
  }, [id]);

  const handleDelete = async () => {
    if (!squad) return;
    const ok = await confirm({ title: "Delete this squad?", description: "It will be archived and kept in past reports. A squad that still has active lieutenants can't be deleted - move them first.", confirmLabel: "Delete", tone: "danger" });
    if (!ok) return;

    const res = await fetch(`/api/groups/${squad.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      toast.error(data.error || "Failed to delete squad");
      return;
    }
    toast.success("Squad deleted successfully");
    setTimeout(() => router.push("/dashboard/squads"), 800);
  };

  if (!squad && failed)
    return (
      <LoadFailed
        message={failed === "missing" ? "This squad doesn't exist or isn't one of yours." : "Couldn't load this squad."}
        backHref="/dashboard/squads"
        backLabel="Squads"
        onRetry={failed === "error" ? fetchSquad : undefined}
      />
    );
  if (!squad) return <LoadingSpinner />;

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <BackLink href="/dashboard/squads">Squads</BackLink>
        <div className="flex items-center gap-2">
          {isManager(role) && <EditGroupModal group={{ ...squad, type: "SQUAD" }} onSuccess={fetchSquad} />}
          {role === "SUPERADMIN" && <ActionMenu items={[{ label: "Delete squad", icon: TrashIcon, tone: "danger", onClick: handleDelete }]} />}
        </div>
      </div>

      <Card className="mb-6">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-extrabold text-neutral-900">{squad.name}</h1>
          <Badge tone="accent">{squad.base?.name ?? "No base"}</Badge>
        </div>
        {squad.description && <p className="mt-1 text-sm text-neutral-600">{squad.description}</p>}
        <dl className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-neutral-500">General in charge</dt>
            <dd className="mt-1 text-sm font-medium text-neutral-900">
              {squad.leader ? (
                <Link href={`/dashboard/generals/${squad.leader.id}`} className="inline-flex items-center gap-2 hover:underline">
                  <Avatar name={squad.leader.name} size="sm" /> {squad.leader.name}
                </Link>
              ) : (
                "Nobody yet"
              )}
            </dd>
          </div>
          {!!squad.support?.length && (
            <div>
              <dt className="text-xs text-neutral-500">Supporting generals</dt>
              <dd className="mt-1 text-sm text-neutral-900">{squad.support.map((s) => s.user.name).join(", ")}</dd>
            </div>
          )}
        </dl>
      </Card>

      {/* Attendance Trend */}
      {(() => {
        // Activities with no ActivityParticipation rows yet (attendance never taken)
        // report rate: null - exclude them rather than counting as 0%, which would
        // understate real attendance.
        const recordedTrend = squad.attendanceTrend.filter((p) => p.rate !== null);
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
                title="Squad Attendance Over Time"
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
              {squad.members?.length ?? 0} Teen{squad.members?.length === 1 ? "" : "s"}
            </Badge>
          </div>
          <div className="mb-3">
            <AddMembersModal endpoint={`/api/groups/${squad.id}/members`} name={squad.name} kind="squad" onAdded={fetchSquad} />
          </div>
          {squad.members?.length ? (
            <ul className="divide-y divide-neutral-200">
              {squad.members.map((teen: any) => (
                <Link href={`/dashboard/lieutenants/${teen.teenId}`} key={teen.teenId} className="block hover:bg-accent-50 rounded-lg px-1">
                  <li className="flex items-center gap-4 py-3">
                    <Avatar name={teen.teen.name ?? "?"} size="sm" />
                    <div>
                      <p className="font-medium text-neutral-900 text-sm">{teen.teen.name}</p>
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
              {squad.activities?.length ?? 0} Activit{squad.activities?.length === 1 ? "y" : "ies"}
            </Badge>
          </div>
          {squad.activities?.length ? (
            <ul className="divide-y divide-neutral-200">
              {squad.activities
                .slice()
                .reverse()
                .map((activity: any) => (
                <Link href={`/dashboard/activities/${activity.id}`} key={activity.id} className="block hover:bg-accent-50 rounded-lg px-1">
                  <li key={activity.id} className="py-3">
                    <div className="flex flex-col">
                      <span className="font-semibold text-neutral-900">{activity.name}</span>
                      <span className="text-xs text-neutral-500">{formatDateUTC(activity.date, { month: "long", day: "numeric", year: "numeric" })}</span>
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
