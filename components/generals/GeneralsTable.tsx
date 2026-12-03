"use client";

import { useSession } from "next-auth/react";
import { ROLE_LABEL, roleLabel } from "@/lib/roles";
import AddGeneralModal from "./AddGeneralModal";
import { useCallback, useEffect, useState } from "react";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import Pagination from "@/components/ui/Pagination";
import Avatar from "@/components/ui/Avatar";
import PersonAvatar from "@/components/ui/PersonAvatar";
import Badge from "@/components/ui/Badge";
import DataTable, { DataColumn } from "@/components/ui/DataTable";
import ListToolbar, { FilterSelect, ResultCount } from "@/components/ui/ListToolbar";

interface General {
  id: string;
  name: string;
  email: string;
  imageKey?: string | null;
  role?: string;
  base: {
    name: string;
  };
}

const generalAvatar = (g: General) =>
  g.imageKey ? (
    <PersonAvatar subject="general" id={g.id} imageKey={g.imageKey} alt={`${g.name}'s profile`} size={32} />
  ) : (
    <Avatar name={g.name ?? "G"} size="sm" />
  );

const roleBadge = (g: General) => (
  <Badge tone={g.role === "SUPERADMIN" ? "accent" : "neutral"} size="sm">
    {roleLabel(g.role)}
  </Badge>
);

const columns: DataColumn<General>[] = [
  {
    key: "name",
    header: "Name",
    primary: true,
    cell: (g) => (
      <span className="inline-flex items-center gap-3">
        <span className="hidden lg:inline-flex">{generalAvatar(g)}</span>
        {g.name}
      </span>
    ),
  },
  { key: "email", header: "Email", cell: (g) => <span className="break-all">{g.email}</span> },
  { key: "role", header: "Role", cell: roleBadge, card: "hidden" },
  { key: "base", header: "Base", cell: (g) => g.base?.name ?? "-" },
];

export default function GeneralsTable({ initialRole = "", initialBaseId = "" }: { initialRole?: string; initialBaseId?: string }) {
  const isSuperAdmin = useSession().data?.user?.role === "SUPERADMIN";
  const [generals, setGenerals] = useState<General[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [role, setRole] = useState(initialRole);
  const [baseId, setBaseId] = useState(initialBaseId);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search);
  const [bases, setBases] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    fetch("/api/bases")
      .then((res) => (res.ok ? res.json() : []))
      .then(setBases);
  }, []);

  const fetchGenerals = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), role, baseId, search: debouncedSearch });
      const res = await fetch(`/api/generals?${params}`);
      if (!res.ok) throw new Error(`The server answered ${res.status}.`);
      const data = await res.json();
      setGenerals(data.generals ?? []);
      setTotalPages(data.totalPages ?? 1);
      setTotal(data.total ?? 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Network error.");
    } finally {
      setLoading(false);
    }
  }, [page, role, baseId, debouncedSearch]);

  useEffect(() => {
    fetchGenerals();
  }, [fetchGenerals]);

  const resetPage = (setter: (v: string) => void) => (v: string) => {
    setter(v);
    setPage(1);
  };

  return (
    <div>
      <ListToolbar
        search={{ value: search, onChange: resetPage(setSearch), placeholder: "Search by name or email…" }}
        filters={
          <>
            <FilterSelect aria-label="Base" value={baseId} onChange={(e) => resetPage(setBaseId)(e.target.value)}>
              <option value="">All bases</option>
              {bases.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect aria-label="Role" value={role} onChange={(e) => resetPage(setRole)(e.target.value)}>
              <option value="">All roles</option>
              {Object.entries(ROLE_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </FilterSelect>
          </>
        }
        count={<ResultCount loading={loading} count={total} noun="person" plural="people" />}
        actions={isSuperAdmin ? <AddGeneralModal onCreated={fetchGenerals} /> : undefined}
      />
      <DataTable
        label="Generals"
        rows={generals}
        columns={columns}
        getRowId={(g) => g.id}
        rowHref={(g) => `/dashboard/generals/${g.id}`}
        cardLeading={generalAvatar}
        cardBadges={roleBadge}
        loading={loading}
        error={error}
        onRetry={fetchGenerals}
        empty={{ title: "Nobody matches these filters", description: "Try another base, role or name." }}
      />
      {totalPages > 1 && <Pagination page={page} totalPages={totalPages} onChange={setPage} />}
    </div>
  );
}
