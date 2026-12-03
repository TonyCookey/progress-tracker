"use client";

import { useLayoutEffect, useRef } from "react";
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, XMarkIcon } from "@heroicons/react/24/outline";
import Button from "@/components/ui/Button";

const MAX = 30;

/** Add, edit, reorder and remove short points. Enter adds the next one; pasted lines become points. */
export default function PointsEditor({ id, label, addLabel, items, onChange }: { id: string; label: string; addLabel: string; items: string[]; onChange: (items: string[]) => void }) {
  const list = useRef<HTMLOListElement>(null);
  // Applied as soon as the new rows are on screen, so fast typing lands in the right one.
  const pending = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (pending.current === null) return;
    list.current?.querySelectorAll("textarea")[pending.current]?.focus();
    pending.current = null;
  });
  const focus = (index: number) => {
    pending.current = index;
  };

  const insert = (at: number, values: string[] = [""]) => {
    if (items.length >= MAX) return;
    focus(at + values.length - 1);
    onChange([...items.slice(0, at), ...values, ...items.slice(at)].slice(0, MAX));
  };
  const move = (from: number, to: number) => {
    const next = [...items];
    next.splice(to, 0, ...next.splice(from, 1));
    focus(to);
    onChange(next);
  };
  const remove = (index: number) => onChange(items.filter((_, i) => i !== index));

  const iconButton = "flex h-11 w-9 shrink-0 items-center justify-center rounded-md text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-400 disabled:opacity-30 md:h-9 md:w-8";
  return (
    <div role="group" aria-labelledby={`${id}-label`} className="min-w-0">
      <h3 id={`${id}-label`} className="mb-2 text-sm font-semibold text-neutral-900">
        {label}
      </h3>
      <ol ref={list} className="space-y-2">
        {items.map((item, i) => (
          <li key={i} className="flex items-start gap-1">
            <textarea
              rows={Math.min(4, Math.max(1, Math.ceil(item.length / 70)))}
              value={item}
              maxLength={500}
              aria-label={`${label} ${i + 1}`}
              onChange={(e) => onChange(items.map((v, j) => (j === i ? e.target.value.replace(/\n/g, " ") : v)))}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  if (item.trim()) insert(i + 1);
                } else if (e.key === "Backspace" && !item) {
                  e.preventDefault();
                  if (i) focus(i - 1);
                  remove(i);
                }
              }}
              onPaste={(e) => {
                const lines = e.clipboardData.getData("text/plain").split(/\r?\n/).map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim()).filter(Boolean);
                if (lines.length < 2) return;
                e.preventDefault();
                onChange([...items.slice(0, i), ...(item.trim() ? [item] : []), ...lines.map((l) => l.slice(0, 500)), ...items.slice(i + 1)].slice(0, MAX));
              }}
              className="min-h-11 w-full min-w-0 resize-none rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-400 md:min-h-0"
            />
            <button type="button" className={iconButton} disabled={i === 0} onClick={() => move(i, i - 1)} aria-label={`Move ${label} ${i + 1} up`}>
              <ArrowUpIcon className="h-4 w-4" />
            </button>
            <button type="button" className={iconButton} disabled={i === items.length - 1} onClick={() => move(i, i + 1)} aria-label={`Move ${label} ${i + 1} down`}>
              <ArrowDownIcon className="h-4 w-4" />
            </button>
            <button type="button" className={iconButton} onClick={() => remove(i)} aria-label={`Remove ${label} ${i + 1}`}>
              <XMarkIcon className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ol>
      {items.length < MAX && (
        <Button type="button" variant="secondary" size="sm" className={items.length ? "mt-2" : ""} onClick={() => insert(items.length)} leftIcon={<PlusIcon className="h-4 w-4" />}>
          {addLabel}
        </Button>
      )}
    </div>
  );
}
