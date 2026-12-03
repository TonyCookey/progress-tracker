"use client";

import { roleLabel } from "@/lib/roles";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import { formatDate, formatDateUTC } from "@/lib/formatDate";
import { formatAge } from "@/lib/calculateAge";
import EditGeneralModal from "@/components/generals/EditGeneralModal";
import LineTrendChart from "@/components/charts/LineTrendChart";
import StatTile from "@/components/charts/StatTile";
import LinkButton from "@/components/ui/LinkButton";
import LoadFailed from "@/components/ui/LoadFailed";
import Card from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";
import ActionMenu from "@/components/ui/ActionMenu";
import BackLink from "@/components/ui/BackLink";
import { TrashIcon } from "@heroicons/react/24/outline";
import Avatar from "@/components/ui/Avatar";
import PersonAvatar from "@/components/ui/PersonAvatar";
import { useToast } from "@/components/ui/Toast";
import { useConfirm } from "@/components/ui/ConfirmDialog";

type TeachingRecord = {
  activityId: string;
  activityName: string;
  date: string;
  attended: boolean;
};

type General = {
  id: string;
  name: string;
  username: string;
  email: string;
  role: string;
  gender: string;
  dateOfBirth: string | null;
  baseId: string;
  base: { id: string; name: string };
  imageKey?: string | null;
  leadingGroups?: { id: string; name: string; type: string; teenCount: number }[];
  supportingGroups?: { group: { id: string; name: string; type: string; teenCount: number } }[];
  teaching: TeachingRecord[];
  teachingRate: number | null;
};

export default function GeneralDetailsPage() {
  const { id } = useParams();
  const { data: session } = useSession();
  const toast = useToast();
  const [general, setGeneral] = useState(null as General | null);
  const [failed, setFailed] = useState<"missing" | "error" | null>(null);
  const [confirm, confirmDialog] = useConfirm();

  async function fetchGeneral() {
    const res = await fetch(`/api/generals/${id}`, { cache: "no-store" });
    if (!res.ok) return setFailed(res.status === 404 ? "missing" : "error");
    const data = await res.json();

    if (!data) {
      console.error("No data found");
      return;
    }
    setGeneral({ ...data, baseId: data.base?.id });
  }

  useEffect(() => {
    fetchGeneral();
  }, [id]);

  const handleDelete = async (generalId: string) => {
    const ok = await confirm({
      title: "Deactivate this account?",
      description: `${general?.name ?? "This account"} will be deactivated and can no longer sign in. Their history stays in reports.`,
      confirmLabel: "Deactivate",
      tone: "danger",
    });
    if (!ok) return;

    const res = await fetch(`/api/generals/${generalId}`, {
      method: "DELETE",
    });

    if (!res.ok) {
      const data = await res.json().catch(() => null);
      console.error("Failed to delete general", data);
      toast.error(data?.message ?? "Couldn't deactivate the account");
      return;
    }
    toast.success("Account deactivated");
    setTimeout(() => (window.location.href = "/dashboard/generals"), 800);
  };

  if (!general && failed)
    return (
      <LoadFailed
        message={failed === "missing" ? "This general doesn't exist or isn't one of yours." : "Couldn't load this general."}
        backHref="/dashboard/generals"
        backLabel="Generals"
        onRetry={failed === "error" ? fetchGeneral : undefined}
      />
    );
  if (!general) return <LoadingSpinner />;

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <BackLink href="/dashboard/generals">Generals</BackLink>
        <div className="flex items-center gap-2">
          {session?.user?.id === general.id && (
            <LinkButton href="/dashboard/profile" variant="secondary" size="sm">
              Edit my profile
            </LinkButton>
          )}
          {session?.user?.role === "SUPERADMIN" && (
            <>
              <EditGeneralModal general={general} onSuccess={fetchGeneral} />
              {session.user.id !== general.id && <ActionMenu items={[{ label: "Deactivate account", icon: TrashIcon, tone: "danger", onClick: () => handleDelete(general.id) }]} />}
            </>
          )}
        </div>
      </div>
      <div className="flex flex-col md:flex-row gap-6 mb-8">
        {/* Profile Card */}
        <Card className="flex-1 flex items-center gap-6">
          {general.imageKey ? (
            <PersonAvatar subject="general" id={general.id} imageKey={general.imageKey} alt={`${general.name}'s profile`} size={80} />
          ) : (
            <Avatar name={general.name ?? "?"} size="lg" />
          )}
          <div>
            <h2 className="text-2xl font-bold mb-2 text-neutral-900">{general.name}</h2>
            <Badge tone="accent" className="mb-2">
              {roleLabel(general.role)}
            </Badge>
            <p className="text-neutral-600 mb-1">
              <strong className="text-neutral-800">Gender:</strong> {general.gender || "Not set"}
            </p>
            <p className="text-neutral-600 mb-1">
              <strong className="text-neutral-800">Date of Birth:</strong> {formatDate(general.dateOfBirth)}
            </p>
          </div>
        </Card>

        {/* Assignments Card */}
        <Card className="flex-1">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-500 mb-4">Assignments</h3>
          <div className="space-y-2 text-sm text-neutral-700">
            <p>
              <strong className="text-neutral-800">Base:</strong> <span className="text-accent-700">{general.base.name}</span>
            </p>
            <div>
              <strong className="text-neutral-800">Leading Groups:</strong>{" "}
              {general.leadingGroups?.length ? (
                <ul className="list-disc list-inside">
                  {general.leadingGroups.map((g) => (
                    <li key={g.id}>
                      <Link href={`/dashboard/${g.type === "PLATOON" ? "platoons" : "squads"}/${g.id}`} className="text-accent-700 hover:underline">
                        {g.name}
                      </Link>{" "}
                      <span className="text-sm text-neutral-500">
                        ({g.teenCount} teen{g.teenCount === 1 ? "" : "s"})
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <span className="text-neutral-500">N/A</span>
              )}
            </div>
            <div>
              <strong className="text-neutral-800">Supporting Groups:</strong>{" "}
              {general.supportingGroups?.length ? (
                <ul className="list-disc list-inside">
                  {general.supportingGroups.map((s) => (
                    <li key={s.group.id}>
                      <Link
                        href={`/dashboard/${s.group.type === "PLATOON" ? "platoons" : "squads"}/${s.group.id}`}
                        className="text-accent-700 hover:underline"
                      >
                        {s.group.name}
                      </Link>{" "}
                      <span className="text-sm text-neutral-500">
                        ({s.group.teenCount} teen{s.group.teenCount === 1 ? "" : "s"})
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <span className="text-neutral-500">None</span>
              )}
            </div>
          </div>
        </Card>
      </div>

      {/* Stat Tiles */}
      <div className={`grid grid-cols-2 gap-4 mb-8 ${formatAge(general.dateOfBirth) ? "md:grid-cols-3" : ""}`}>
        {formatAge(general.dateOfBirth) && <StatTile label="Age" value={formatAge(general.dateOfBirth)!} />}
        <StatTile label="Activities Taught" value={general.teaching.length} />
        <StatTile label="Teaching Attendance Rate" value={general.teachingRate !== null ? `${general.teachingRate}%` : "N/A"} />
      </div>

      {/* Teacher Attendance */}
      <Card className="mb-8">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-500 mb-4">Teaching Activity</h3>
        {general.teaching.length ? (
          <>
            <LineTrendChart
              title="Teaching Attendance Trend"
              labels={general.teaching.map((t) => formatDateUTC(t.date, { month: "short", day: "numeric" }))}
              series={[
                {
                  name: "Cumulative Attendance Rate",
                  data: general.teaching.reduce<number[]>((acc, t, i) => {
                    const attendedSoFar = general.teaching.slice(0, i + 1).filter((x) => x.attended).length;
                    acc.push(Math.round((attendedSoFar / (i + 1)) * 100));
                    return acc;
                  }, []),
                },
              ]}
              formatValue={(n) => `${n}%`}
            />
            <ul className="divide-y divide-neutral-100 mt-4">
              {general.teaching
                .slice()
                .reverse()
                .map((t) => (
                  <li key={t.activityId} className="flex items-center justify-between py-2">
                    <Link href={`/dashboard/activities/${t.activityId}`} className="text-sm font-medium text-neutral-800 hover:underline">
                      {t.activityName}
                    </Link>
                    <span className="text-xs text-neutral-500">{formatDateUTC(t.date, { month: "short", day: "numeric", year: "numeric" })}</span>
                    <Badge tone={t.attended ? "success" : "danger"} size="sm">
                      {t.attended ? "Attended" : "Absent"}
                    </Badge>
                  </li>
                ))}
            </ul>
          </>
        ) : (
          <p className="text-neutral-500">No teaching activity recorded yet.</p>
        )}
      </Card>

      {confirmDialog}
    </div>
  );
}
