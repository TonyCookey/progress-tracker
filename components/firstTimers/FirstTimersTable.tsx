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
import MakeLieutenantForm from "@/components/lieutenants/MakeLieutenantForm";
import FirstTimerForm, { FirstTimer } from "./FirstTimerForm";

const progress = (ft: FirstTimer) => (
  <span className="inline-flex flex-wrap gap-1">
    <Badge tone={ft.followedUp ? "success" : "warning"} size="sm">
      {ft.followedUp ? "Followed up" : "Not followed up"}
    </Badge>
    {ft.returned && (
      <Badge tone="accent" size="sm">
        Returned
      </Badge>
    )}
    {ft.teenId && (
      <Badge tone="accent" size="sm">
        Lieutenant
      </Badge>
    )}
  </span>
);

const columns: DataColumn<FirstTimer>[] = [
  { key: "name", header: "Name", primary: true, cell: (ft) => ft.name },
  { key: "gender", header: "Gender", cell: (ft) => ft.gender ?? "-", hideBelowXl: true },
  { key: "visitDate", header: "Visit date", cell: (ft) => formatDate(ft.visitDate), className: "whitespace-nowrap" },
  { key: "base", header: "Base", cell: (ft) => ft.base?.name ?? "-" },
  { key: "progress", header: "Progress", cell: progress, card: "hidden" },
];

type Dialog = { kind: "add" } | { kind: "edit" | "convert"; record: FirstTimer } | null;

export default function FirstTimersTable() {
  const toast = useToast();
  const router = useRouter();
  const [confirm, confirmDialog] = useConfirm();
  const { bases, isSuperAdmin } = useBases();
  const list = usePagedList<FirstTimer>("/api/first-timers");
  const [dialog, setDialog] = useState<Dialog>(null);
  const close = () => setDialog(null);
  const done = () => {
    close();
    list.reload();
  };

  const remove = async (ft: FirstTimer) => {
    if (!(await confirm({ title: `Delete ${ft.name}?`, description: "This first timer record will be archived and left out of reports.", confirmLabel: "Delete", tone: "danger" }))) return;
    const res = await fetch(`/api/first-timers/${ft.id}`, { method: "DELETE" });
    if (!res.ok) return void toast.error((await readApiError(res, "Couldn't delete it")).message);
    toast.success("First timer deleted");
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
        count={<ResultCount loading={list.loading} count={list.total} noun="first timer" />}
        actions={
          <Button onClick={() => setDialog({ kind: "add" })} leftIcon={<PlusIcon className="h-4 w-4" />}>
            Add first timer
          </Button>
        }
      />
      <DataTable
        label="First timers"
        rows={list.rows}
        columns={columns}
        getRowId={(ft) => ft.id}
        onRowClick={(ft) => setDialog({ kind: "edit", record: ft })}
        cardBadges={progress}
        rowActions={(ft) => (
          <div className="flex items-center justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setDialog({ kind: "edit", record: ft })}>
              Edit
            </Button>
            <ActionMenu
              label={`Actions for ${ft.name}`}
              items={[
                { label: "Make a lieutenant", icon: UserPlusIcon, hidden: !!ft.teenId, onClick: () => setDialog({ kind: "convert", record: ft }) },
                { label: "View lieutenant", icon: ArrowRightIcon, hidden: !ft.teenId, onClick: () => router.push(`/dashboard/lieutenants/${ft.teenId}`) },
                { label: "Delete", icon: TrashIcon, tone: "danger", separated: true, hidden: !isSuperAdmin, onClick: () => remove(ft) },
              ]}
            />
          </div>
        )}
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        empty={list.search || list.baseId ? { title: "Nobody matches", description: "Try another name or base." } : { title: "No first timers yet" }}
      />
      {list.totalPages > 1 && <Pagination page={list.page} totalPages={list.totalPages} onChange={list.setPage} />}

      <Modal isOpen={!!dialog} onClose={close} title={dialog?.kind === "add" ? "Add first timer" : dialog?.kind === "convert" ? `Make ${dialog.record.name} a lieutenant` : "Edit first timer"} size="lg">
        {dialog?.kind === "add" && <FirstTimerForm onSuccess={done} onCancel={close} />}
        {dialog?.kind === "edit" && <FirstTimerForm firstTimer={dialog.record} onSuccess={done} onCancel={close} />}
        {dialog?.kind === "convert" && <MakeLieutenantForm endpoint={`/api/first-timers/${dialog.record.id}/convert`} record={dialog.record} onSuccess={done} onCancel={close} />}
      </Modal>
      {confirmDialog}
    </div>
  );
}
