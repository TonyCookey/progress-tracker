"use client";

import { sortName } from "@/lib/names";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { MagnifyingGlassIcon, UserPlusIcon, CheckIcon } from "@heroicons/react/24/outline";
import Avatar from "@/components/ui/Avatar";
import PersonAvatar from "@/components/ui/PersonAvatar";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import Input from "@/components/ui/Input";
import SegmentedToggle from "@/components/ui/SegmentedToggle";
import Spinner from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { TEEN_STATUS_LABEL } from "@/lib/teens";

// ---------------------------------------------------------------------------
// Attendance register (S16): phone-first, whole-row toggles, changes batched locally
// and saved with ONE debounced bulk PUT (`/participation` or `/teacher-participation`).
// A failed save keeps the rows dirty and retries with backoff; marks the server rejects
// (400 fieldErrors keyed by id) are reverted and reported, the rest are resent.
// ---------------------------------------------------------------------------

export type RegisterSummary = { present: number; total: number; recorded: boolean; loaded: boolean };

type Person = {
  id: string;
  name: string;
  /** Platoon (teens) or role (generals) shown under the name. */
  subtitle: string | null;
  /** Platoon id for the platoon filter chips; "" = no platoon. Teens only. */
  groupKey?: string;
  imageKey?: string | null;
  status?: keyof typeof TEEN_STATUS_LABEL;
  visitor?: boolean;
  /** Has a saved participation row (present or absent). */
  marked: boolean;
};

type Kind = "teen" | "general";
type SaveState = "idle" | "pending" | "saving" | "saved" | "error";

const DEBOUNCE_MS = 700;
const MAX_RETRY_MS = 30_000;

const CONFIG: Record<Kind, { path: string; idKey: "teenId" | "userId"; noun: string; plural: string }> = {
  teen: { path: "participation", idKey: "teenId", noun: "teen", plural: "teens" },
  general: { path: "teacher-participation", idKey: "userId", noun: "general", plural: "generals" },
};

function toPeople(kind: Kind, data: any[]): { people: Person[]; attended: Record<string, boolean> } {
  const attended: Record<string, boolean> = {};
  const people = data.map((row) => {
    attended[row.id] = !!row.attended;
    if (kind === "teen") {
      return {
        id: row.id,
        name: sortName(row.name),
        subtitle: row.platoon?.name ?? null,
        groupKey: row.platoon?.id ?? "",
        imageKey: row.imageKey ?? null,
        status: row.status,
        visitor: !!row.visitor,
        marked: !!row.participationId,
      } as Person;
    }
    return { id: row.id, name: sortName(row.name), subtitle: row.role ?? null, marked: !!row.participationId } as Person;
  });
  people.sort(byName);
  return { people, attended };
}

// Alphabetical whatever the spacing or capitals: some older names were saved with stray spaces.
const byName = (a: { name: string }, b: { name: string }) => sortName(a.name).localeCompare(sortName(b.name), "en", { sensitivity: "base" });

function useRegister(activityId: string, kind: Kind, readOnly: boolean) {
  const toast = useToast();
  const cfg = CONFIG[kind];
  const [people, setPeople] = useState<Person[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Current (local) value per id, and the last value the server confirmed.
  const [local, setLocal] = useState<Record<string, boolean>>({});
  const saved = useRef<Record<string, boolean>>({});
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [saveState, setSaveState] = useState<SaveState>("idle");

  const localRef = useRef(local);
  localRef.current = local;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const inFlight = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryDelay = useRef(2000);
  const stopped = useRef(false); // 401/403: don't keep hammering the server
  const flushRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    let cancelled = false;
    setLoaded(false);
    fetch(`/api/activities/${activityId}/${cfg.path}`)
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!res.ok || !Array.isArray(data)) throw new Error(data?.error ?? `Could not load the ${cfg.plural}`);
        return data;
      })
      .then((data) => {
        if (cancelled) return;
        const { people, attended } = toPeople(kind, data);
        setPeople(people);
        setLocal(attended);
        saved.current = { ...attended };
        setLoaded(true);
      })
      .catch((e) => {
        if (!cancelled) {
          setLoadError(e.message);
          setLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activityId, kind, cfg.path, cfg.plural]);

  const flush = useCallback(async () => {
    timer.current = null;
    if (inFlight.current || stopped.current) return;
    const ids = Array.from(dirtyRef.current);
    if (!ids.length) {
      setSaveState((s) => (s === "idle" ? s : "saved"));
      return;
    }
    const sent: Record<string, boolean> = {};
    for (const id of ids) sent[id] = !!localRef.current[id];

    inFlight.current = true;
    setSaveState("saving");
    let nextDelay: number | null = null;
    try {
      const res = await fetch(`/api/activities/${activityId}/${cfg.path}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ marks: ids.map((id) => ({ [cfg.idKey]: id, attended: sent[id] })) }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        retryDelay.current = 2000;
        for (const id of ids) saved.current[id] = sent[id];
        setPeople((prev) => prev.map((p) => (sent[p.id] !== undefined ? { ...p, marked: true } : p)));
        // Rows changed again while the request was in flight stay dirty.
        setDirty((prev) => {
          const next = new Set(prev);
          for (const id of ids) if (localRef.current[id] === sent[id]) next.delete(id);
          return next;
        });
      } else if (res.status === 400 && body.fieldErrors && ids.some((id) => body.fieldErrors[id])) {
        // Some marks were rejected (e.g. a teen who has since left): revert just those
        // and send the rest again straight away.
        const rejected = ids.filter((id) => body.fieldErrors[id]);
        setLocal((prev) => {
          const next = { ...prev };
          for (const id of rejected) next[id] = saved.current[id] ?? false;
          return next;
        });
        setDirty((prev) => {
          const next = new Set(prev);
          for (const id of rejected) next.delete(id);
          return next;
        });
        const names = rejected.map((id) => people.find((p) => p.id === id)?.name ?? id);
        toast.error(`Couldn't save ${names.join(", ")}: ${body.fieldErrors[rejected[0]][0]}`);
        nextDelay = 0;
      } else if (res.status === 401 || res.status === 403) {
        stopped.current = true;
        setSaveState("error");
        toast.error(body.error ?? "You can't change attendance for this activity");
      } else {
        throw new Error(body.error ?? `Save failed (${res.status})`);
      }
    } catch {
      // Network/server error: keep everything dirty and retry with backoff.
      setSaveState("error");
      nextDelay = retryDelay.current;
      retryDelay.current = Math.min(retryDelay.current * 2, MAX_RETRY_MS);
    } finally {
      inFlight.current = false;
    }
    if (stopped.current) return;
    if (nextDelay !== null) {
      timer.current = setTimeout(() => flushRef.current(), nextDelay);
      return;
    }
    // More changes arrived while saving: save them too.
    if (dirtyRef.current.size) {
      setSaveState("pending");
      timer.current = setTimeout(() => flushRef.current(), DEBOUNCE_MS);
    } else setSaveState("saved");
  }, [activityId, cfg.path, cfg.idKey, people, toast]);
  flushRef.current = flush;

  const schedule = useCallback(() => {
    if (inFlight.current) return; // the in-flight save picks up new changes when it finishes
    if (timer.current) clearTimeout(timer.current);
    setSaveState("pending");
    timer.current = setTimeout(() => flushRef.current(), DEBOUNCE_MS);
  }, []);

  const setMany = useCallback(
    (ids: string[], value: boolean) => {
      if (readOnly || !ids.length) return;
      stopped.current = false;
      setLocal((prev) => ({ ...prev, ...Object.fromEntries(ids.map((id) => [id, value])) }));
      setDirty((prev) => {
        const next = new Set(prev);
        for (const id of ids) next.add(id);
        return next;
      });
      schedule();
    },
    [readOnly, schedule],
  );

  const toggle = useCallback((id: string) => setMany([id], !localRef.current[id]), [setMany]);

  const addPerson = useCallback(
    (person: Person) => {
      setPeople((prev) => (prev.some((p) => p.id === person.id) ? prev : [...prev, person].sort(byName)));
      saved.current[person.id] = false;
      setMany([person.id], true);
    },
    [setMany],
  );

  const retryNow = useCallback(() => {
    stopped.current = false;
    retryDelay.current = 2000;
    if (timer.current) clearTimeout(timer.current);
    flushRef.current();
  }, []);

  // Warn before leaving with unsaved marks; flush timers on unmount.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current.size || inFlight.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const present = people.filter((p) => local[p.id]).length;
  const recorded = people.some((p) => p.marked) || dirty.size > 0;
  return { people, loaded, loadError, local, dirty, saveState, present, recorded, toggle, setMany, addPerson, retryNow };
}

function SaveIndicator({ state, dirtyCount, onRetry }: { state: SaveState; dirtyCount: number; onRetry: () => void }) {
  if (state === "error")
    return (
      <button type="button" onClick={onRetry} className="text-xs font-medium text-danger-700 underline underline-offset-2" aria-live="polite">
        {dirtyCount} unsaved · retry
      </button>
    );
  const text = state === "saving" ? "Saving…" : state === "pending" ? "Unsaved changes…" : state === "saved" ? "Saved" : "";
  return (
    <span className={clsx("text-xs", state === "saved" ? "text-success-700" : "text-neutral-500")} aria-live="polite">
      {state === "saved" && <CheckIcon className="inline h-3.5 w-3.5 mr-0.5 -mt-0.5" aria-hidden />}
      {text}
    </span>
  );
}

type Filter = "all" | "present" | "absent" | `g:${string}`;

function RegisterList({
  activityId,
  kind,
  readOnly,
  allowLateJoiners,
  onSummary,
}: {
  activityId: string;
  kind: Kind;
  readOnly: boolean;
  allowLateJoiners: boolean;
  onSummary?: (s: RegisterSummary) => void;
}) {
  const cfg = CONFIG[kind];
  const reg = useRegister(activityId, kind, readOnly);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [confirm, setConfirm] = useState<null | "all" | "clear">(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    onSummary?.({ present: reg.present, total: reg.people.length, recorded: reg.recorded, loaded: reg.loaded });
  }, [onSummary, reg.present, reg.people.length, reg.recorded, reg.loaded]);

  const platoons = useMemo(() => {
    if (kind !== "teen") return [];
    const map = new Map<string, string>();
    for (const p of reg.people) map.set(p.groupKey ?? "", p.subtitle ?? "No platoon");
    return Array.from(map.entries()).sort((a, b) => (a[0] === "" ? 1 : b[0] === "" ? -1 : a[1].localeCompare(b[1])));
  }, [kind, reg.people]);

  const q = search.trim().toLowerCase();
  const visible = reg.people.filter((p) => {
    if (q && !p.name.toLowerCase().includes(q)) return false;
    if (filter === "present") return !!reg.local[p.id];
    if (filter === "absent") return !reg.local[p.id];
    if (filter.startsWith("g:")) return (p.groupKey ?? "") === filter.slice(2);
    return true;
  });

  const total = reg.people.length;
  const pct = total ? Math.round((reg.present / total) * 100) : 0;
  const filtered = visible.length !== total;
  const toMarkPresent = visible.filter((p) => !reg.local[p.id]).map((p) => p.id);
  const toClear = visible.filter((p) => reg.local[p.id]).map((p) => p.id);

  const chips: { label: string; value: Filter }[] = [
    { label: `All ${total}`, value: "all" },
    { label: `Present ${reg.present}`, value: "present" },
    { label: `Absent ${total - reg.present}`, value: "absent" },
    ...(platoons.length > 1 ? platoons.map(([id, name]) => ({ label: name, value: `g:${id}` as Filter })) : []),
  ];

  if (!reg.loaded)
    return (
      <div className="flex justify-center py-10">
        <Spinner size={32} fullScreen={false} />
      </div>
    );
  if (reg.loadError) return <p className="py-6 text-sm text-danger-700">{reg.loadError}</p>;

  return (
    <div>
      {/* Sticky header: count + progress, search, filters, bulk actions. top-16 = below the fixed top bar. */}
      <div className="sticky top-16 z-10 -mx-4 sm:-mx-6 bg-white/95 backdrop-blur px-4 sm:px-6 pt-3 pb-3 border-b border-neutral-100 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-neutral-700">
            <span className="text-xl font-bold text-neutral-900 tabular-nums">{reg.present}</span>
            <span className="tabular-nums"> / {total}</span> present
            {!reg.recorded && <span className="ml-2 text-xs font-medium text-warning-700">Not recorded yet</span>}
          </p>
          <SaveIndicator state={reg.saveState} dirtyCount={reg.dirty.size} onRetry={reg.retryNow} />
        </div>
        <div
          className="h-2 w-full rounded-pill bg-neutral-100 overflow-hidden"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={reg.present}
          aria-label={`${reg.present} of ${total} present`}
        >
          <div className="h-full bg-accent-500 transition-all" style={{ width: `${pct}%` }} />
        </div>
        <div className="relative">
          <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${cfg.plural}…`}
            aria-label={`Search ${cfg.plural}`}
            className="w-full rounded-lg border border-neutral-300 bg-white py-2.5 pl-9 pr-3 text-base sm:text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-accent-400"
          />
        </div>
        <SegmentedToggle options={chips} value={filter} onChange={setFilter} className="w-full" />
        {!readOnly && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => setConfirm("all")} disabled={!toMarkPresent.length}>
              Mark all{filtered ? ` ${visible.length} shown` : ""} present
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirm("clear")} disabled={!toClear.length}>
              Clear all{filtered ? " shown" : ""}
            </Button>
            {allowLateJoiners && (
              <Button size="sm" variant="ghost" leftIcon={<UserPlusIcon className="h-4 w-4" />} onClick={() => setAdding(true)} className="sm:ml-auto">
                Add a {cfg.noun} not on this list
              </Button>
            )}
          </div>
        )}
      </div>

      {readOnly && (
        <p className="mt-3 rounded-lg bg-neutral-50 px-3 py-2 text-xs text-neutral-500">
          View only — attendance for another base can only be marked by its own leaders.
        </p>
      )}

      {!visible.length ? (
        <p className="py-8 text-center text-sm text-neutral-500">{total ? `No ${cfg.plural} match.` : `No ${cfg.plural} on this register.`}</p>
      ) : (
        <ul className="divide-y divide-neutral-100 -mx-4 sm:-mx-6">
          {visible.map((person) => {
            const present = !!reg.local[person.id];
            const unsaved = reg.dirty.has(person.id);
            return (
              <li key={person.id}>
                <button
                  type="button"
                  onClick={() => reg.toggle(person.id)}
                  disabled={readOnly}
                  aria-pressed={present}
                  className={clsx(
                    "w-full flex items-center gap-3 px-4 sm:px-6 py-3 min-h-16 text-left transition-colors disabled:cursor-default",
                    present ? "bg-accent-50/60" : "bg-white",
                    !readOnly && "active:bg-neutral-100 hover:bg-neutral-50",
                  )}
                >
                  {kind === "teen" && person.imageKey ? (
                    <PersonAvatar subject="teen" id={person.id} imageKey={person.imageKey} alt={person.name} size={40} />
                  ) : (
                    <Avatar name={person.name} size="md" />
                  )}
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-medium text-neutral-900 truncate">{person.name}</span>
                    <span className="flex flex-wrap items-center gap-1.5 text-xs text-neutral-500">
                      <span className="truncate">{person.subtitle ?? (kind === "teen" ? "No platoon" : "")}</span>
                      {person.visitor && (
                        <Badge tone="accent" size="sm">
                          Visitor
                        </Badge>
                      )}
                      {person.status && person.status !== "ACTIVE" && (
                        <Badge tone="neutral" size="sm">
                          {TEEN_STATUS_LABEL[person.status]}
                        </Badge>
                      )}
                    </span>
                  </span>
                  {unsaved && <span className="h-2 w-2 shrink-0 rounded-full bg-warning-500" title="Not saved yet" aria-label="Not saved yet" />}
                  <span
                    className={clsx(
                      "shrink-0 rounded-pill px-3 py-1.5 text-xs font-semibold",
                      present ? "bg-accent-600 text-white" : "bg-neutral-100 text-neutral-600",
                    )}
                  >
                    {present ? "Present ✓" : "Absent"}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <Modal isOpen={confirm !== null} onClose={() => setConfirm(null)} title={confirm === "all" ? "Mark everyone present?" : "Clear attendance?"} size="sm">
        <p className="text-sm text-neutral-600">
          {confirm === "all"
            ? `Mark ${toMarkPresent.length} ${toMarkPresent.length === 1 ? cfg.noun : cfg.plural}${filtered ? " in this view" : ""} present. You can still untick anyone afterwards.`
            : `Mark ${toClear.length} ${toClear.length === 1 ? cfg.noun : cfg.plural}${filtered ? " in this view" : ""} absent.`}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirm(null)}>
            Cancel
          </Button>
          <Button
            variant={confirm === "clear" ? "danger" : "primary"}
            onClick={() => {
              if (confirm === "all") reg.setMany(toMarkPresent, true);
              else if (confirm === "clear") reg.setMany(toClear, false);
              setConfirm(null);
            }}
          >
            {confirm === "all" ? "Mark present" : "Clear"}
          </Button>
        </div>
      </Modal>

      {allowLateJoiners && (
        <LateJoinerModal
          activityId={activityId}
          isOpen={adding}
          onClose={() => setAdding(false)}
          onPick={(p) => {
            reg.addPerson(p);
            setAdding(false);
          }}
        />
      )}
    </div>
  );
}

// "Add a teen not on this list": searches the activity's base (server applies the
// scope + read rules) for teens who aren't on the register, e.g. a visitor from another
// platoon at a platoon-only activity. They're saved as present and flagged Visitor.
function LateJoinerModal({ activityId, isOpen, onClose, onPick }: { activityId: string; isOpen: boolean; onClose: () => void; onPick: (p: Person) => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<any[] | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      setLoading(true);
      fetch(`/api/activities/${activityId}/participation?candidates=${encodeURIComponent(query.trim())}`, { signal: ctrl.signal })
        .then((res) => (res.ok ? res.json() : []))
        .then((data) => setResults(Array.isArray(data) ? data : []))
        .catch(() => {})
        .finally(() => setLoading(false));
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [activityId, query, isOpen]);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Add a teen not on this list" size="md">
      <Input type="search" placeholder="Search by name…" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
      <p className="mt-2 text-xs text-neutral-500">Teens from this activity&apos;s base who aren&apos;t on the register. They&apos;ll be marked present as a visitor.</p>
      <ul className="mt-3 divide-y divide-neutral-100 -mx-5 sm:-mx-6">
        {loading && !results && (
          <li className="flex justify-center py-6">
            <Spinner size={32} fullScreen={false} />
          </li>
        )}
        {results?.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              className="w-full flex items-center gap-3 px-5 sm:px-6 py-3 min-h-14 text-left hover:bg-neutral-50 active:bg-neutral-100"
              onClick={() =>
                onPick({ id: t.id, name: t.name, subtitle: t.platoon?.name ?? null, groupKey: t.platoon?.id ?? "", imageKey: t.imageKey, visitor: true, marked: false })
              }
            >
              <Avatar name={t.name} size="sm" />
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-medium text-neutral-900 truncate">{t.name}</span>
                <span className="block text-xs text-neutral-500">{t.platoon?.name ?? "No platoon"}</span>
              </span>
              <span className="text-xs font-semibold text-accent-700">Add</span>
            </button>
          </li>
        ))}
        {results && !results.length && <li className="px-5 sm:px-6 py-6 text-center text-sm text-neutral-500">No other teens found.</li>}
      </ul>
    </Modal>
  );
}

export default function AttendanceRegister({
  activityId,
  readOnly = false,
  onSummary,
}: {
  activityId: string;
  readOnly?: boolean;
  /** Teen register counts, for the page's stats card ("Not recorded" when nothing is marked). */
  onSummary?: (s: RegisterSummary) => void;
}) {
  const [tab, setTab] = useState<Kind>("teen");
  return (
    <div>
      <div className="mb-3">
        <SegmentedToggle
          options={[
            { label: "Teens", value: "teen" as Kind },
            { label: "Generals", value: "general" as Kind },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>
      {/* Both stay mounted so switching tabs never drops unsaved marks. */}
      <div hidden={tab !== "teen"}>
        <RegisterList activityId={activityId} kind="teen" readOnly={readOnly} allowLateJoiners onSummary={onSummary} />
      </div>
      <div hidden={tab !== "general"}>
        <RegisterList activityId={activityId} kind="general" readOnly={readOnly} allowLateJoiners={false} />
      </div>
    </div>
  );
}
