"use client";

import { isManager } from "@/lib/roles";
import { useEffect, useRef, useState } from "react";
import { TrashIcon } from "@heroicons/react/24/outline";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { formatDate } from "@/lib/formatDate";
import { formatMoney } from "@/lib/formatMoney";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";
import ActionMenu from "@/components/ui/ActionMenu";
import DataTable, { DataColumn } from "@/components/ui/DataTable";
import LinkButton from "@/components/ui/LinkButton";
import ListToolbar, { FilterSelect, ResultCount } from "@/components/ui/ListToolbar";
import Input from "@/components/ui/Input";
import Button from "@/components/ui/Button";
import Pagination from "@/components/ui/Pagination";
import Modal from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";

export default function OfferingsTable() {
  const toast = useToast();
  const { data: session } = useSession();
  const user = session?.user;
  const isSuperAdmin = user?.role === "SUPERADMIN";
  const canEditOffering = isManager(user?.role);
  const [offerings, setOfferings] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalAmount, setTotalAmount] = useState(0);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0);
  // "" = all bases, "cross-base" = offerings with no base; non-superadmins are scoped server-side.
  const [baseId, setBaseId] = useState("");
  const [type, setType] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [bases, setBases] = useState([]);
  const [offeringTypes, setOfferingTypes] = useState<{ key: string; label: string }[]>([]);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; service: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (isSuperAdmin) {
      fetch("/api/bases")
        .then((res) => res.json())
        .then(setBases);
    }
    fetch("/api/refdata?category=offering_type")
      .then((res) => (res.ok ? res.json() : []))
      .then(setOfferingTypes);
  }, [isSuperAdmin]);

  const limit = 10;
  const fetchData = async () => {
    const params = new URLSearchParams({ page: String(page), limit: String(limit), search: debouncedSearch, baseId, type, from, to });
    const id = ++request.current;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/offerings?${params}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`The server answered ${res.status}.`);
      const { offerings, total, totalAmount } = await res.json();
      // A newer filter or page is already on its way.
      if (id !== request.current) return;
      setOfferings(offerings ?? []);
      setTotal(total ?? 0);
      setTotalAmount(totalAmount ?? 0);
    } catch (e) {
      if (id === request.current) setError(e instanceof Error ? e.message : "Network error.");
    } finally {
      if (id === request.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (user) fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, page, debouncedSearch, baseId, type, from, to]);

  const withReset = (setter: (v: string) => void) => (v: string) => {
    setter(v);
    setPage(1);
  };

  const handleDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/offerings/${pendingDelete.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toast.error(data.error || "Failed to delete offering");
        return;
      }
      setPendingDelete(null);
      toast.success("Offering deleted");
      fetchData();
    } catch {
      toast.error("Failed to delete offering");
    } finally {
      setDeleting(false);
    }
  };

  const typeLabel = (off: any) => offeringTypes.find((t: any) => t.key === off.type)?.label ?? off.type ?? "-";
  const columns: DataColumn<any>[] = [
    { key: "service", header: "Service", primary: true, cell: (off) => off.service },
    { key: "amount", header: "Amount", align: "right", cell: (off) => <span className="font-semibold tabular-nums text-success-700">{formatMoney(Number(off.amount))}</span> },
    { key: "date", header: "Date", cell: (off) => formatDate(off.date), className: "whitespace-nowrap" },
    // S17: the linked activity, if any.
    {
      key: "activity",
      header: "Activity",
      cell: (off) =>
        off.activity ? (
          <Link href={`/dashboard/activities/${off.activity.id}`} className="text-accent-700 hover:underline">
            {off.activity.name}
          </Link>
        ) : (
          <span className="text-neutral-400">Not linked</span>
        ),
    },
    { key: "base", header: "Base", cell: (off) => off.base?.name ?? "Cross base" },
    { key: "type", header: "Type", cell: typeLabel, hideBelowXl: true },
  ];

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const filtered = !!(search || type || from || to || baseId);

  return (
    <div>
      <ListToolbar
        search={{ value: search, onChange: withReset(setSearch), placeholder: "Search by service…" }}
        filters={
          <>
            {isSuperAdmin && (
              <FilterSelect aria-label="Base" value={baseId} onChange={(e) => withReset(setBaseId)(e.target.value)}>
                <option value="">All bases</option>
                {bases.map((b: any) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
                <option value="cross-base">Cross base</option>
              </FilterSelect>
            )}
            <FilterSelect aria-label="Type" value={type} onChange={(e) => withReset(setType)(e.target.value)}>
              <option value="">All types</option>
              {offeringTypes.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </FilterSelect>
            <Input type="date" aria-label="From date" title="From" value={from} max={to || undefined} onChange={(e) => withReset(setFrom)(e.target.value)} pill wrapperClassName="!w-auto" />
            <span className="text-sm text-neutral-500">to</span>
            <Input type="date" aria-label="To date" title="To" value={to} min={from || undefined} onChange={(e) => withReset(setTo)(e.target.value)} pill wrapperClassName="!w-auto" />
          </>
        }
        count={
          <>
            <ResultCount loading={loading} count={total} noun="offering" />
            <span className="ml-3">
              Total <span className="font-semibold tabular-nums text-success-700">{formatMoney(totalAmount)}</span>
            </span>
          </>
        }
      />
      <DataTable
        label="Offerings"
        rows={offerings as any[]}
        columns={columns}
        getRowId={(off) => off.id}
        rowActions={
          canEditOffering
            ? (off) => (
                <div className="flex items-center justify-end gap-2">
                  <LinkButton href={`/dashboard/offerings/${off.id}/edit`} variant="secondary" size="sm">
                    Edit
                  </LinkButton>
                  <ActionMenu label={`Actions for ${off.service}`} items={[{ label: "Delete", icon: TrashIcon, tone: "danger", hidden: !isSuperAdmin, onClick: () => setPendingDelete({ id: off.id, service: off.service }) }]} />
                </div>
              )
            : undefined
        }
        loading={loading}
        error={error}
        onRetry={fetchData}
        empty={filtered ? { title: "No offerings found", description: "Try a different search, date or filter." } : { title: "No offerings yet" }}
      />
      {totalPages > 1 && <Pagination page={page} totalPages={totalPages} onChange={setPage} />}

      <Modal isOpen={!!pendingDelete} onClose={() => setPendingDelete(null)} title="Delete this offering?" size="sm">
        <p className="text-sm text-neutral-600">
          {pendingDelete?.service ? `“${pendingDelete.service}” ` : ""}will be archived and left out of totals, analytics and reports.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setPendingDelete(null)}>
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
