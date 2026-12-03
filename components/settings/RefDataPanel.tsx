"use client";

import { useCallback, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { ArrowPathIcon, NoSymbolIcon, PlusIcon } from "@heroicons/react/24/outline";
import { applyFieldErrors, readApiError } from "@/lib/apiErrors";
import ActionMenu from "@/components/ui/ActionMenu";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import DataTable from "@/components/ui/DataTable";
import Input from "@/components/ui/Input";
import Modal from "@/components/ui/Modal";
import { FormActions, FormBody, FormSection } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";

type Item = { id: string; key: string; label: string; sortOrder: number; active: boolean };
type Values = { label: string; sortOrder: number };

function ItemForm({ category, item, onSuccess, onCancel }: { category: string; item?: Item; onSuccess: () => void; onCancel: () => void }) {
  const toast = useToast();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ defaultValues: { label: item?.label ?? "", sortOrder: item?.sortOrder ?? 0 } });

  const onSubmit = async (data: Values) => {
    try {
      const res = await fetch(item ? `/api/refdata/${item.id}` : "/api/refdata", {
        method: item ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item ? data : { category, label: data.label }),
      });
      if (!res.ok) {
        const { message, fieldErrors } = await readApiError(res, "Couldn't save");
        toast.error(applyFieldErrors(setError, fieldErrors, ["label", "sortOrder"]) ? "Please fix the highlighted fields." : message);
        return;
      }
      toast.success(item ? "Changes saved" : "Added");
      onSuccess();
    } catch {
      toast.error("Couldn't reach the server. Try again.");
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <FormBody>
        <FormSection columns={1}>
          <Input label="Name" isRequired error={errors.label?.message} {...register("label", { validate: (v) => !!v.trim() || "Name is required" })} />
          {item && <Input label="Order" type="number" inputMode="numeric" hint="Lower numbers come first in lists." error={errors.sortOrder?.message} {...register("sortOrder", { valueAsNumber: true })} />}
        </FormSection>
      </FormBody>
      <FormActions onCancel={onCancel} isSubmitting={isSubmitting} submitLabel={item ? "Save changes" : "Add"} submittingLabel="Saving…" />
    </form>
  );
}

function Category({ category, title, noun }: { category: string; title: string; noun: string }) {
  const toast = useToast();
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Item | "add" | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/refdata?category=${category}&includeInactive=true`, { cache: "no-store" });
      if (!res.ok) throw new Error(`The server answered ${res.status}.`);
      setItems(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Network error.");
    } finally {
      setLoading(false);
    }
  }, [category]);
  useEffect(() => {
    load();
  }, [load]);

  const toggle = async (item: Item) => {
    setBusy(item.id);
    try {
      const res = await fetch(`/api/refdata/${item.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !item.active }),
      });
      if (!res.ok) return void toast.error((await readApiError(res, "Couldn't update it")).message);
      toast.success(item.active ? `${item.label} is now hidden from lists` : `${item.label} is back in lists`);
      load();
    } catch {
      toast.error("Couldn't reach the server. Try again.");
    } finally {
      setBusy(null);
    }
  };

  const close = () => setDialog(null);
  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-neutral-900">{title}</h2>
        <Button size="sm" variant="secondary" onClick={() => setDialog("add")} leftIcon={<PlusIcon className="h-4 w-4" />}>
          Add {noun}
        </Button>
      </div>
      <DataTable
        label={title}
        rows={items}
        getRowId={(i) => i.id}
        columns={[
          { key: "label", header: "Name", primary: true, cell: (i) => i.label },
          { key: "order", header: "Order", align: "right", cell: (i) => i.sortOrder },
          { key: "status", header: "Status", cell: (i) => <Badge tone={i.active ? "success" : "neutral"} size="sm">{i.active ? "Active" : "Hidden"}</Badge> },
        ]}
        onRowClick={setDialog}
        rowActions={(i) => (
          <div className="flex items-center justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setDialog(i)}>
              Edit
            </Button>
            <ActionMenu
              label={`Actions for ${i.label}`}
              disabled={busy === i.id}
              items={[{ label: i.active ? "Hide from lists" : "Show in lists", icon: i.active ? NoSymbolIcon : ArrowPathIcon, tone: i.active ? "warning" : "default", onClick: () => toggle(i) }]}
            />
          </div>
        )}
        loading={loading}
        error={error}
        onRetry={load}
        empty={{ title: `No ${noun}s yet` }}
      />
      <Modal isOpen={!!dialog} onClose={close} title={dialog === "add" ? `Add ${noun}` : `Edit ${noun}`} size="md">
        {dialog && (
          <ItemForm
            category={category}
            item={dialog === "add" ? undefined : dialog}
            onCancel={close}
            onSuccess={() => {
              close();
              load();
            }}
          />
        )}
      </Modal>
    </section>
  );
}

export default function RefDataPanel() {
  return (
    <div className="space-y-8">
      <Category category="activity_type" title="Activity types" noun="activity type" />
      <Category category="offering_type" title="Offering types" noun="offering type" />
    </div>
  );
}
