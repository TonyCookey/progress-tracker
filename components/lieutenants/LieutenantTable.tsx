"use client";

import { isManager } from "@/lib/roles";
import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { ArrowUpTrayIcon, ArrowPathIcon } from "@heroicons/react/24/outline";
import { formatAge } from "@/lib/calculateAge";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import PersonAvatar from "@/components/ui/PersonAvatar";
import Avatar from "@/components/ui/Avatar";
import Badge, { BadgeTone } from "@/components/ui/Badge";
import Pagination from "@/components/ui/Pagination";
import DataTable, { DataColumn } from "@/components/ui/DataTable";
import ListToolbar, { FilterSelect, ResultCount } from "@/components/ui/ListToolbar";
import ActionMenu from "@/components/ui/ActionMenu";
import CreateLieutenantModal from "./CreateLieutenantsModal";

const STATUS_LABEL: Record<string, string> = { ACTIVE: "Active", INACTIVE: "Inactive", LEFT: "Left", GRADUATED: "Graduated" };
const STATUS_TONE: Record<string, BadgeTone> = { ACTIVE: "success", INACTIVE: "warning", LEFT: "neutral", GRADUATED: "accent" };

type TeenRow = {
  id: string;
  name: string;
  rank: string;
  gender: string;
  dateOfBirth: string | null;
  imageKey?: string | null;
  status: string;
  base?: { name: string } | null;
};

const teenAvatar = (lt: TeenRow) =>
  lt.imageKey ? (
    <PersonAvatar subject="teen" id={lt.id} imageKey={lt.imageKey} alt={`${lt.name}'s profile`} size={32} />
  ) : (
    <Avatar name={lt.name ?? "L"} size="sm" />
  );

const rankBadge = (lt: TeenRow) => (
  <Badge tone={lt.rank === "CAPTAIN" ? "accent" : "neutral"} size="sm">
    {lt.rank === "CAPTAIN" ? "Captain" : "Lieutenant"}
  </Badge>
);

const statusBadge = (lt: TeenRow) => (
  <Badge tone={STATUS_TONE[lt.status] ?? "neutral"} size="sm">
    {STATUS_LABEL[lt.status] ?? lt.status}
  </Badge>
);

const columns: DataColumn<TeenRow>[] = [
  {
    key: "name",
    header: "Name",
    primary: true,
    cell: (lt) => (
      <span className="inline-flex items-center gap-3">
        <span className="hidden lg:inline-flex">{teenAvatar(lt)}</span>
        {lt.name}
      </span>
    ),
  },
  { key: "rank", header: "Rank", cell: rankBadge, card: "hidden" },
  { key: "gender", header: "Gender", cell: (lt) => lt.gender || "-" },
  // #10: a missing DOB is "Not set", never "56 yrs".
  { key: "age", header: "Age", cell: (lt) => formatAge(lt.dateOfBirth) ?? <span className="text-neutral-400">Not set</span> },
  { key: "base", header: "Base", cell: (lt) => lt.base?.name ?? "-" },
  { key: "status", header: "Status", cell: statusBadge, card: "hidden" },
];

export default function LieutenantTable({ initialBaseId = "", initialStatus = "" }: { initialBaseId?: string; initialStatus?: string }) {
  const router = useRouter();
  const { data: session } = useSession();
  const user = session?.user;
  const isSuperAdmin = user?.role === "SUPERADMIN";
  const canManage = isManager(user?.role);
  const [lieutenants, setLieutenants] = useState<TeenRow[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search);
  // "" = all bases (superadmin only; everyone else is scoped to their base server-side).
  const [baseId, setBaseId] = useState(initialBaseId);
  const [rank, setRank] = useState("");
  const [status, setStatus] = useState(initialStatus);
  const [bases, setBases] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isSuperAdmin) {
      fetch("/api/bases")
        .then((res) => (res.ok ? res.json() : []))
        .then(setBases);
    }
  }, [isSuperAdmin]);

  const limit = 10;
  const userId = user?.id;
  const fetchData = useCallback(async () => {
    if (!userId) return;
    const params = new URLSearchParams({ page: String(page), limit: String(limit), search: debouncedSearch, baseId, rank, status });
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/lieutenants?${params}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`The server answered ${res.status}.`);
      const { data, total } = await res.json();
      setLieutenants(data ?? []);
      setTotal(total ?? 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Network error.");
    } finally {
      setLoading(false);
    }
  }, [userId, page, debouncedSearch, baseId, rank, status]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const withReset = (setter: (v: string) => void) => (v: string) => {
    setter(v);
    setPage(1);
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const filtered = !!(search || baseId || rank || status);

  return (
    <div>
      <ListToolbar
        search={{ value: search, onChange: withReset(setSearch), placeholder: "Search by name…" }}
        filters={
          <>
            {isSuperAdmin && (
              <FilterSelect aria-label="Base" value={baseId} onChange={(e) => withReset(setBaseId)(e.target.value)}>
                <option value="">All bases</option>
                {bases.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </FilterSelect>
            )}
            <FilterSelect aria-label="Rank" value={rank} onChange={(e) => withReset(setRank)(e.target.value)}>
              <option value="">All ranks</option>
              <option value="LIEUTENANT">Lieutenant</option>
              <option value="CAPTAIN">Captain</option>
            </FilterSelect>
            <FilterSelect aria-label="Status" value={status} onChange={(e) => withReset(setStatus)(e.target.value)}>
              <option value="">On the roster</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
              <option value="LEFT">Left</option>
              <option value="GRADUATED">Graduated</option>
            </FilterSelect>
          </>
        }
        count={<ResultCount loading={loading} count={total} noun="teen" />}
        actions={
          <>
            {canManage && <CreateLieutenantModal onCreated={fetchData} />}
            <ActionMenu
              label="More list actions"
              items={[
                { label: "Refresh", icon: ArrowPathIcon, onClick: fetchData },
                {
                  label: "Bulk upload (CSV)",
                  icon: ArrowUpTrayIcon,
                  description: "Add many lieutenants from a spreadsheet",
                  onClick: () => router.push("/dashboard/lieutenants/bulk-upload"),
                  hidden: !canManage,
                },
              ]}
            />
          </>
        }
      />

      <DataTable
        label="Lieutenants"
        rows={lieutenants}
        columns={columns}
        getRowId={(lt) => lt.id}
        rowHref={(lt) => `/dashboard/lieutenants/${lt.id}`}
        cardLeading={teenAvatar}
        cardBadges={(lt) => (
          <>
            {rankBadge(lt)}
            {statusBadge(lt)}
          </>
        )}
        loading={loading}
        error={error}
        onRetry={fetchData}
        empty={
          filtered
            ? { title: "No teens match these filters", description: "Try a different name, rank or status." }
            : { title: "No lieutenants yet", description: canManage ? "Add a lieutenant, or bulk upload a CSV." : "Lieutenants in the platoons and squads you lead appear here." }
        }
      />

      {totalPages > 1 && <Pagination page={page} totalPages={totalPages} onChange={setPage} />}
    </div>
  );
}
