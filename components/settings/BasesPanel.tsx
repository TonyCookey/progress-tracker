"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { PlusIcon } from "@heroicons/react/24/outline";
import { applyFieldErrors, readApiError } from "@/lib/apiErrors";
import Button from "@/components/ui/Button";
import DataTable from "@/components/ui/DataTable";
import Input from "@/components/ui/Input";
import ListToolbar, { ResultCount } from "@/components/ui/ListToolbar";
import Modal from "@/components/ui/Modal";
import { FormActions, FormBody, FormSection } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";

type Base = { id: string; name: string; label: string | null };

function BaseForm({ base, onSuccess, onCancel }: { base?: Base; onSuccess: () => void; onCancel: () => void }) {
  const toast = useToast();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { name: base?.name ?? "", label: base?.label ?? "" } });

  const onSubmit = async (data: { name: string; label: string }) => {
    try {
      const res = await fetch(base ? `/api/bases/${base.id}` : "/api/bases", {
        method: base ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const { message, fieldErrors } = await readApiError(res, "Couldn't save the base");
        toast.error(applyFieldErrors(setError, fieldErrors, ["name", "label"]) ? "Please fix the highlighted fields." : message);
        return;
      }
      toast.success(base ? "Changes saved" : "Base added");
      onSuccess();
    } catch {
      toast.error("Couldn't reach the server. Try again.");
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <FormBody>
        <FormSection columns={1}>
          <Input label="Name" isRequired placeholder="e.g. Charlie" error={errors.name?.message} {...register("name", { validate: (v) => !!v.trim() || "Name is required" })} />
          <Input label="Report name" placeholder="e.g. Downtown" hint="Shown on monthly reports. The base name is used if this is empty." error={errors.label?.message} {...register("label")} />
        </FormSection>
      </FormBody>
      <FormActions onCancel={onCancel} isSubmitting={isSubmitting} submitLabel={base ? "Save changes" : "Add base"} submittingLabel="Saving…" />
    </form>
  );
}

export default function BasesPanel() {
  const [bases, setBases] = useState<Base[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Base | "add" | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/bases", { cache: "no-store" });
      if (!res.ok) throw new Error(`The server answered ${res.status}.`);
      setBases(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Network error.");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
  }, []);

  const close = () => setDialog(null);
  return (
    <div>
      <ListToolbar
        count={<ResultCount loading={loading} count={bases.length} noun="base" />}
        actions={
          <Button onClick={() => setDialog("add")} leftIcon={<PlusIcon className="h-4 w-4" />}>
            Add base
          </Button>
        }
      />
      <DataTable
        label="Bases"
        rows={bases}
        getRowId={(b) => b.id}
        columns={[
          { key: "name", header: "Name", primary: true, cell: (b) => b.name },
          { key: "label", header: "Report name", cell: (b) => b.label || <span className="text-neutral-400">Same as name</span> },
        ]}
        onRowClick={setDialog}
        rowActions={(b) => (
          <Button variant="secondary" size="sm" onClick={() => setDialog(b)}>
            Edit
          </Button>
        )}
        loading={loading}
        error={error}
        onRetry={load}
        empty={{ title: "No bases yet" }}
      />
      <Modal isOpen={!!dialog} onClose={close} title={dialog === "add" ? "Add base" : "Edit base"} size="md">
        {dialog && (
          <BaseForm
            base={dialog === "add" ? undefined : dialog}
            onCancel={close}
            onSuccess={() => {
              close();
              load();
            }}
          />
        )}
      </Modal>
    </div>
  );
}
