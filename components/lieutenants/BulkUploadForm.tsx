"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpTrayIcon } from "@heroicons/react/24/outline";
import { useBases } from "@/lib/hooks/useBases";
import { readApiError } from "@/lib/apiErrors";
import Card from "@/components/ui/Card";
import Select from "@/components/ui/Select";
import { FieldLabel, FieldMessage } from "@/components/ui/Field";
import { FormActions } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";

type UploadResult = { inserted?: number; invalid?: number; skipped: string[]; message: string };

export default function BulkUploadForm() {
  const toast = useToast();
  const { bases, isSuperAdmin, ownBaseId } = useBases();
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [baseId, setBaseId] = useState("");
  const [errors, setErrors] = useState<{ file?: string; baseId?: string }>({});
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<UploadResult | null>(null);

  useEffect(() => {
    if (!isSuperAdmin) setBaseId(ownBaseId);
  }, [isSuperAdmin, ownBaseId]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found = { file: file ? undefined : "Choose a CSV file", baseId: baseId ? undefined : "Base is required" };
    setErrors(found);
    if (found.file || found.baseId) return;
    setLoading(true);
    setResult(null);
    try {
      const body = new FormData();
      body.append("file", file!);
      body.append("baseId", baseId);
      const res = await fetch("/api/bulk-upload/teens", { method: "POST", body });
      if (!res.ok) return void toast.error((await readApiError(res, "Couldn't upload the file")).message);
      setResult(await res.json());
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
    } catch {
      toast.error("Couldn't reach the server. Try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card>
      <form onSubmit={submit} noValidate>
        <div className="space-y-4">
          <Select id="bulk-base" label="Base" isRequired error={errors.baseId} value={baseId} onChange={(e) => setBaseId(e.target.value)}>
            <option value="">Select a base</option>
            {bases.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
          <div>
            <FieldLabel htmlFor="bulk-file" isRequired>
              CSV file
            </FieldLabel>
            <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-neutral-300 bg-neutral-50 px-4 py-4 text-sm text-neutral-600 hover:border-accent-400 focus-within:ring-2 focus-within:ring-accent-400">
              <ArrowUpTrayIcon className="h-5 w-5 shrink-0 text-neutral-400" />
              <span className="min-w-0 truncate">{file ? file.name : "Choose a file"}</span>
              <input id="bulk-file" ref={fileRef} type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </label>
            <FieldMessage error={errors.file} hint="Two columns: name and gender. Names already in the base are skipped." />
          </div>
          {result && (
            <div role="status" className="rounded-lg bg-success-50 p-3 text-sm text-success-700">
              <p className="font-medium">{result.inserted ? `${result.inserted} added.` : "Nobody was added."}</p>
              {!!result.invalid && <p>{result.invalid} rows had no name or gender.</p>}
              {result.skipped.length > 0 && <p>Already in this base: {result.skipped.join(", ")}</p>}
            </div>
          )}
        </div>
        <FormActions isSubmitting={loading} submitLabel="Upload" submittingLabel="Uploading…" />
      </form>
    </Card>
  );
}
