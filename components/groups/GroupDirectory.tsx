"use client";

import { ReactNode, useMemo, useState } from "react";
import Avatar from "@/components/ui/Avatar";
import Badge from "@/components/ui/Badge";
import DataTable, { DataColumn } from "@/components/ui/DataTable";
import ListToolbar, { FilterChips, ResultCount } from "@/components/ui/ListToolbar";

type GroupRow = {
  id: string;
  name: string;
  baseId: string;
  description?: string | null;
  base?: { name: string } | null;
  leader?: { name: string } | null;
  _count?: { teens?: number; members?: number };
};

const membersOf = (g: GroupRow) => g._count?.teens ?? g._count?.members ?? 0;

// Shared squads/platoons listing: base filter chips (links driven by ?baseId=, so dashboard
// cards can deep-link to "Alpha squads"), client-side name search, DataTable rows.
export default function GroupDirectory({
  groups,
  bases,
  baseId,
  basePath,
  noun,
  actions,
}: {
  groups: GroupRow[];
  bases: { id: string; name: string }[];
  baseId?: string;
  basePath: string;
  noun: "squad" | "platoon";
  /** Primary action (e.g. the create modal) shown at the right of the toolbar. */
  actions?: ReactNode;
}) {
  const [search, setSearch] = useState("");
  const inBase = baseId ? groups.filter((g) => g.baseId === baseId) : groups;
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? inBase.filter((g) => g.name.toLowerCase().includes(q) || g.leader?.name?.toLowerCase().includes(q)) : inBase;
  }, [inBase, search]);

  const columns: DataColumn<GroupRow>[] = [
    {
      key: "name",
      header: "Name",
      primary: true,
      cell: (g) => (
        <span className="inline-flex items-center gap-3">
          <span className="hidden lg:inline-flex">
            <Avatar name={g.name ?? noun[0].toUpperCase()} size="sm" />
          </span>
          {g.name}
        </span>
      ),
    },
    { key: "leader", header: "Leader", cell: (g) => g.leader?.name ?? <span className="text-neutral-400">No leader</span> },
    { key: "base", header: "Base", cell: (g) => g.base?.name ?? "-" },
    { key: "members", header: "Members", align: "right", cell: (g) => membersOf(g) },
  ];

  const chips = [
    { value: "", label: "All bases", count: groups.length, href: basePath },
    ...bases.map((b) => ({ value: b.id, label: b.name, count: groups.filter((g) => g.baseId === b.id).length, href: `${basePath}?baseId=${b.id}` })),
  ];

  return (
    <div>
      <ListToolbar
        search={{ value: search, onChange: setSearch, placeholder: `Search ${noun}s or leaders…` }}
        filters={bases.length > 1 ? <FilterChips label="Filter by base" options={chips} value={baseId ?? ""} /> : undefined}
        count={<ResultCount count={visible.length} noun={noun} />}
        actions={actions}
      />
      <DataTable
        label={`${noun[0].toUpperCase()}${noun.slice(1)}s`}
        rows={visible}
        columns={columns}
        getRowId={(g) => g.id}
        rowHref={(g) => `${basePath}/${g.id}`}
        cardLeading={(g) => <Avatar name={g.name ?? noun[0].toUpperCase()} size="md" />}
        cardBadges={(g) => (
          <Badge tone="neutral" size="sm">
            {membersOf(g)} {membersOf(g) === 1 ? "member" : "members"}
          </Badge>
        )}
        empty={
          search
            ? { title: `No ${noun}s match “${search}”`, description: "Try another name." }
            : { title: `No ${noun}s ${baseId ? "in this base " : ""}yet`, description: `Create a ${noun} to get started.` }
        }
      />
    </div>
  );
}
