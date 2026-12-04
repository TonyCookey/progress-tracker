"use client";

import { useEffect, useMemo, useState } from "react";
import { UserPlusIcon } from "@heroicons/react/24/outline";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import Checkbox from "@/components/ui/Checkbox";
import Input from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { readApiError } from "@/lib/apiErrors";

type Candidate = { id: string; name: string; /** Where the teen is now, when adding them here would move them. */ current: { name: string } | null };

/** Tick many lieutenants and add them to a platoon, squad or household in one go. */
export default function AddMembersModal({ endpoint, name, kind, onAdded }: { endpoint: string; name: string; kind: "platoon" | "squad" | "household"; onAdded: () => void }) {
  const toast = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [teens, setTeens] = useState<Candidate[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setTeens(null);
    setError(null);
    setSearch("");
    setPicked(new Set());
    fetch(endpoint, { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error((await readApiError(res, "Couldn't load lieutenants")).message);
        setTeens(await res.json());
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Couldn't load lieutenants"));
  }, [isOpen, endpoint]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (teens ?? []).filter((t) => !q || t.name.toLowerCase().includes(q));
  }, [teens, search]);

  // Only platoon/household moves need a warning: a teen can be in many squads.
  const moving = (teens ?? []).filter((t) => picked.has(t.id) && t.current).length;

  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const save = async () => {
    setSaving(true);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teenIds: Array.from(picked), move: moving > 0 }),
      });
      if (!res.ok) return void toast.error((await readApiError(res, "Couldn't add lieutenants")).message);
      toast.success(`Added ${picked.size} to ${name}`);
      setIsOpen(false);
      onAdded();
    } catch {
      toast.error("Couldn't reach the server. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Button size="sm" onClick={() => setIsOpen(true)} leftIcon={<UserPlusIcon className="h-4 w-4" />}>
        Add lieutenants
      </Button>
      <Modal isOpen={isOpen} onClose={() => !saving && setIsOpen(false)} title={`Add lieutenants to ${name}`} size="lg">
        <Input label="Search" id="member-search" placeholder="Search by name…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="mt-3 max-h-[45vh] overflow-y-auto space-y-0.5 rounded-xl border border-neutral-200 p-1.5" aria-busy={!teens && !error}>
          {error ? (
            <p className="p-4 text-sm text-danger-500">{error}</p>
          ) : !teens ? (
            <p className="p-4 text-sm text-neutral-500">Loading…</p>
          ) : visible.length === 0 ? (
            <p className="p-4 text-sm text-neutral-500">{teens.length ? "Nobody matches that name." : "Nobody left to add."}</p>
          ) : (
            visible.map((t) => (
              <Checkbox
                key={t.id}
                id={`member-${t.id}`}
                label={t.name}
                hint={t.current ? `Currently in ${t.current.name}` : undefined}
                checked={picked.has(t.id)}
                onChange={() => toggle(t.id)}
                wrapperClassName="items-center"
              />
            ))
          )}
        </div>
        {moving > 0 && (
          <p className="mt-3 rounded-lg bg-warning-50 px-3 py-2 text-sm text-warning-700">
            {moving} {moving === 1 ? "lieutenant is" : "lieutenants are"} in another {kind} and will be moved here.
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setIsOpen(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={save} isLoading={saving} disabled={!picked.size}>
            {moving > 0 ? `Add ${picked.size} and move ${moving}` : `Add ${picked.size || ""}`.trim()}
          </Button>
        </div>
      </Modal>
    </>
  );
}
