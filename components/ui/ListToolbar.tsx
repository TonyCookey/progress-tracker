"use client";

import { ReactNode, SelectHTMLAttributes, forwardRef } from "react";
import Link from "next/link";
import clsx from "clsx";
import { MagnifyingGlassIcon, XMarkIcon } from "@heroicons/react/24/outline";

/**
 * Toolbar above a DataTable (S18a): search, filters, result count, primary action right.
 *
 *   <ListToolbar
 *     search={{ value: search, onChange: setSearch, placeholder: "Search by name…" }}
 *     filters={<FilterSelect aria-label="Rank" value={rank} onChange={…}>…</FilterSelect>}
 *     count={<ResultCount loading={loading} count={total} noun="teen" />}
 *     actions={<Button>Add lieutenant</Button>}
 *   />
 *
 * Wraps on narrow screens: actions first row (right), then search full-width, then filters.
 */
export default function ListToolbar({
  search,
  filters,
  count,
  actions,
  className,
}: {
  search?: { value: string; onChange: (value: string) => void; placeholder?: string; label?: string };
  filters?: ReactNode;
  count?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={clsx("mb-4 flex flex-col gap-3", className)}>
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center">
        {search && <SearchInput {...search} className="md:w-64 lg:w-72" />}
        {filters && <div className="flex flex-wrap items-center gap-2">{filters}</div>}
        {(count || actions) && (
          <div className="flex items-center justify-between gap-3 md:ml-auto">
            {count && <div className="text-sm text-neutral-500 whitespace-nowrap">{count}</div>}
            {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
          </div>
        )}
      </div>
    </div>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder = "Search…",
  label = "Search",
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  className?: string;
}) {
  return (
    <div className={clsx("relative w-full", className)}>
      <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" aria-hidden="true" />
      <input
        type="search"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="min-h-11 w-full rounded-pill border border-neutral-300 bg-white py-2 pl-9 pr-9 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-400 md:min-h-0 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-pill text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
        >
          <XMarkIcon className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

/** Compact select for toolbar filters (no visible label - pass aria-label). */
export const FilterSelect = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={clsx(
      "min-h-11 rounded-pill border bg-white py-2 pl-3 pr-8 text-sm focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-400 md:min-h-0",
      // Highlight a filter that is narrowing the list.
      props.value ? "border-accent-300 text-accent-800" : "border-neutral-300 text-neutral-700",
      className,
    )}
    {...props}
  >
    {children}
  </select>
));
FilterSelect.displayName = "FilterSelect";

/** "12 teens" / "Loading…" */
export function ResultCount({ count, noun, plural, loading }: { count: number; noun: string; plural?: string; loading?: boolean }) {
  if (loading && !count) return <span aria-live="polite">Loading…</span>;
  return (
    <span aria-live="polite">
      <span className="font-semibold text-neutral-700 tabular-nums">{count}</span> {count === 1 ? noun : (plural ?? `${noun}s`)}
    </span>
  );
}

/**
 * Pill chips for one filter dimension. With `href` they are links (keeps deep links like
 * `?baseId=` working on server-rendered lists); with `onSelect` they are buttons.
 */
export function FilterChips<V extends string>({
  options,
  value,
  onSelect,
  label,
}: {
  options: { value: V; label: string; count?: number; href?: string }[];
  value: V;
  onSelect?: (value: V) => void;
  label: string;
}) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => {
        const active = o.value === value;
        const cls = clsx(
          "inline-flex min-h-11 items-center gap-1.5 rounded-pill px-3 py-1.5 text-sm font-medium transition-colors md:min-h-0",
          active ? "bg-accent-600 text-white" : "border border-neutral-200 bg-white text-neutral-700 hover:border-accent-300",
        );
        const inner = (
          <>
            {o.label}
            {o.count !== undefined && <span className={active ? "text-white/80" : "text-neutral-400"}>{o.count}</span>}
          </>
        );
        return o.href ? (
          <Link key={o.value || "all"} href={o.href} aria-current={active ? "page" : undefined} className={cls}>
            {inner}
          </Link>
        ) : (
          <button key={o.value || "all"} type="button" aria-pressed={active} onClick={() => onSelect?.(o.value)} className={cls}>
            {inner}
          </button>
        );
      })}
    </nav>
  );
}
