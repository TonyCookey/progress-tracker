"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { ClipboardDocumentCheckIcon } from "@heroicons/react/24/outline";
import { formatDateUTC } from "@/lib/formatDate";
import Badge from "@/components/ui/Badge";
import DataTable, { DataColumn } from "@/components/ui/DataTable";
import LinkButton from "@/components/ui/LinkButton";
import ListToolbar, { FilterSelect, ResultCount } from "@/components/ui/ListToolbar";
import Pagination from "@/components/ui/Pagination";

type Activity = {
  id: string;
  name: string;
  type: string;
  date: string;
  isCrossBase: boolean;
  baseId: string | null;
  base?: { name: string };
  groups: { id: string; name: string; type: "PLATOON" | "SQUAD" }[];
  _count?: { teenParticipation: number };
  /** Participation rows of any kind; 0 = attendance not recorded yet (S16). */
  markedCount?: number;
};

const PAGE_SIZE = 15;
const isRecorded = (a: Activity) => (a.markedCount ?? a._count?.teenParticipation ?? 0) > 0;

const groupBadges = (a: Activity) =>
  a.groups?.length ? (
    <span className="inline-flex flex-wrap gap-1">
      {a.groups.map((g) => (
        <Badge key={g.id} tone={g.type === "PLATOON" ? "success" : "neutral"} size="sm">
          {g.name}
        </Badge>
      ))}
    </span>
  ) : (
    <span className="text-neutral-400">Everyone</span>
  );

const columns: DataColumn<Activity>[] = [
  { key: "name", header: "Name", primary: true, cell: (a) => a.name },
  { key: "type", header: "Type", cell: (a) => a.type },
  { key: "date", header: "Date", cell: (a) => formatDateUTC(a.date, { day: "numeric", month: "short", year: "numeric" }), className: "whitespace-nowrap" },
  { key: "base", header: "Base", cell: (a) => (a.isCrossBase ? "Cross base" : (a.base?.name ?? "-")) },
  { key: "for", header: "For", cell: groupBadges, hideBelowXl: true },
  { key: "present", header: "Present", align: "right", cell: (a) => (isRecorded(a) ? (a._count?.teenParticipation ?? 0) : <span className="whitespace-nowrap text-xs text-warning-700">Not recorded</span>) },
];

export default function ActivitiesTable() {
  const isSuperAdmin = useSession().data?.user?.role === "SUPERADMIN";
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [baseFilter, setBaseFilter] = useState("");
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/activities", { cache: "no-store" });
      if (!res.ok) throw new Error(`The server answered ${res.status}.`);
      const data = await res.json();
      setActivities(Array.isArray(data) ? data : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Network error.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const types = useMemo(() => Array.from(new Set(activities.map((a) => a.type))).sort(), [activities]);
  const bases = useMemo(() => Array.from(new Map(activities.filter((a) => a.baseId && a.base).map((a) => [a.baseId!, a.base!.name])).entries()), [activities]);

  const filtered = activities.filter(
    (a) =>
      (!search.trim() || a.name.toLowerCase().includes(search.trim().toLowerCase())) &&
      (!type || a.type === type) &&
      (!baseFilter || (baseFilter === "cross-base" ? a.isCrossBase : a.baseId === baseFilter)),
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const reset = (fn: (v: string) => void) => (v: string) => {
    fn(v);
    setPage(1);
  };

  return (
    <div>
      <ListToolbar
        search={{ value: search, onChange: reset(setSearch), placeholder: "Search activities…" }}
        filters={
          <>
            <FilterSelect aria-label="Activity type" value={type} onChange={(e) => reset(setType)(e.target.value)}>
              <option value="">All types</option>
              {types.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </FilterSelect>
            {isSuperAdmin && (
              <FilterSelect aria-label="Base" value={baseFilter} onChange={(e) => reset(setBaseFilter)(e.target.value)}>
                <option value="">All bases</option>
                {bases.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
                <option value="cross-base">Cross base</option>
              </FilterSelect>
            )}
          </>
        }
        count={<ResultCount loading={loading} count={filtered.length} noun="activity" plural="activities" />}
      />
      <DataTable
        label="Activities"
        rows={filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)}
        columns={columns}
        getRowId={(a) => a.id}
        rowHref={(a) => `/dashboard/activities/${a.id}`}
        rowActions={(a) => (
          <LinkButton href={`/dashboard/activities/${a.id}#register`} size="sm" variant={isRecorded(a) ? "secondary" : "primary"} className="whitespace-nowrap" leftIcon={<ClipboardDocumentCheckIcon className="h-4 w-4" />}>
            {isRecorded(a) ? "Attendance" : "Take attendance"}
          </LinkButton>
        )}
        loading={loading}
        error={error}
        onRetry={load}
        empty={search || type || baseFilter ? { title: "No activities found", description: "Try a different search or filter." } : { title: "No activities yet" }}
      />
      {totalPages > 1 && <Pagination page={page} totalPages={totalPages} onChange={setPage} />}
    </div>
  );
}
