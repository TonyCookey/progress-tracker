"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRightIcon, PlusIcon, TrashIcon, UserPlusIcon } from "@heroicons/react/24/outline";
import { formatDate } from "@/lib/formatDate";
import { readApiError } from "@/lib/apiErrors";
import { useBases } from "@/lib/hooks/useBases";
import { usePagedList } from "@/lib/hooks/usePagedList";
import ActionMenu from "@/components/ui/ActionMenu";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import DataTable, { DataColumn } from "@/components/ui/DataTable";
import ListToolbar, { FilterSelect, ResultCount } from "@/components/ui/ListToolbar";
import Modal from "@/components/ui/Modal";
import Pagination from "@/components/ui/Pagination";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/Toast";
import NewConvertForm, { NewConvert } from "./NewConvertForm";
import MakeLieutenantForm from "@/components/lieutenants/MakeLieutenantForm";

const progress = (nc: NewConvert) => (
  <span className="inline-flex flex-wrap gap-1">
    <Badge tone={nc.followedUp ? "success" : "warning"} size="sm">
      {nc.followedUp ? "Followed up" : "Not followed up"}
    </Badge>
    {nc.becameTeen && (
      <Badge tone="accent" size="sm">
        Lieutenant
      </Badge>
    )}
  </span>
);

const columns: DataColumn<NewConvert>[] = [
  { key: "name", header: "Name", primary: true, cell: (nc) => nc.name },
  { key: "gender", header: "Gender", cell: (nc) => nc.gender ?? "-", hideBelowXl: true },
  { key: "date", header: "Date", cell: (nc) => formatDate(nc.date), className: "whitespace-nowrap" },
  { key: "base", header: "Base", cell: (nc) => nc.base?.name ?? "Cross base" },
  { key: "progress", header: "Progress", cell: progress, card: "hidden" },
];

type Dialog = { kind: "add" } | { kind: "edit" | "convert"; record: NewConvert } | null;

export default function NewConvertsTable() {
  const toast = useToast();
  const router = useRouter();
  const [confirm, confirmDialog] = useConfirm();
  const { bases, isSuperAdmin } = useBases();
  const list = usePagedList<NewConvert>("/api/new-converts");
  const [dialog, setDialog] = useState<Dialog>(null);
  const close = () => setDialog(null);
  const done = () => {
    close();
    list.reload();
  };

  const remove = async (nc: NewConvert) => {
    if (!(await confirm({ title: `Delete ${nc.name}?`, description: "This new convert record will be archived and left out of reports.", confirmLabel: "Delete", tone: "danger" }))) return;
    const res = await fetch(`/api/new-converts/${nc.id}`, { method: "DELETE" });
    if (!res.ok) return void toast.error((await readApiError(res, "Couldn't delete it")).message);
    toast.success("New convert deleted");
    list.reload();
  };

  return (
    <div>
      <ListToolbar
        search={{ value: list.search, onChange: list.setSearch, placeholder: "Search by name…" }}
        filters={
          isSuperAdmin ? (
            <FilterSelect aria-label="Base" value={list.baseId} onChange={(e) => list.setBaseId(e.target.value)}>
              <option value="">All bases</option>
              {bases.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </FilterSelect>
          ) : undefined
        }
        count={<ResultCount loading={list.loading} count={list.total} noun="new convert" />}
        actions={
          <Button onClick={() => setDialog({ kind: "add" })} leftIcon={<PlusIcon className="h-4 w-4" />}>
            Add new convert
          </Button>
        }
      />
      <DataTable
        label="New converts"
        rows={list.rows}
        columns={columns}
        getRowId={(nc) => nc.id}
        onRowClick={(nc) => setDialog({ kind: "edit", record: nc })}
        cardBadges={progress}
        rowActions={(nc) => (
          <div className="flex items-center justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setDialog({ kind: "edit", record: nc })}>
              Edit
            </Button>
            <ActionMenu
              label={`Actions for ${nc.name}`}
              items={[
                { label: "Make a lieutenant", icon: UserPlusIcon, hidden: !!nc.teenId, onClick: () => setDialog({ kind: "convert", record: nc }) },
                { label: "View lieutenant", icon: ArrowRightIcon, hidden: !nc.teenId, onClick: () => router.push(`/dashboard/lieutenants/${nc.teenId}`) },
                { label: "Delete", icon: TrashIcon, tone: "danger", separated: true, hidden: !isSuperAdmin, onClick: () => remove(nc) },
              ]}
            />
          </div>
        )}
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        empty={list.search || list.baseId ? { title: "Nobody matches", description: "Try another name or base." } : { title: "No new converts yet" }}
      />
      {list.totalPages > 1 && <Pagination page={list.page} totalPages={list.totalPages} onChange={list.setPage} />}

      <Modal isOpen={!!dialog} onClose={close} title={dialog?.kind === "add" ? "Add new convert" : dialog?.kind === "convert" ? `Make ${dialog.record.name} a lieutenant` : "Edit new convert"} size="lg">
        {dialog?.kind === "add" && <NewConvertForm onSuccess={done} onCancel={close} />}
        {dialog?.kind === "edit" && <NewConvertForm newConvert={dialog.record} onSuccess={done} onCancel={close} />}
        {dialog?.kind === "convert" && <MakeLieutenantForm endpoint={`/api/new-converts/${dialog.record.id}/convert`} record={dialog.record} onSuccess={done} onCancel={close} />}
      </Modal>
      {confirmDialog}
    </div>
  );
}
