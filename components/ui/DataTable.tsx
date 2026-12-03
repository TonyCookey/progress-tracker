"use client";

import { KeyboardEvent, MouseEvent, ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { ChevronRightIcon, ExclamationTriangleIcon } from "@heroicons/react/24/outline";
import { Table, TableContainer, TableHead, TableHeaderCell, TableRow, TableCell } from "./Table";
import EmptyState from "./EmptyState";
import Button from "./Button";

export type DataColumn<T> = {
  /** Stable key (also the React key). */
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /** The row's title: bold, wrapped in a link to `rowHref` (keyboard access), the card heading below `lg`. */
  primary?: boolean;
  align?: "left" | "right";
  /** Extra classes for the table cell (e.g. "whitespace-nowrap"). */
  className?: string;
  /** Hide this column in the table below `xl` (still shown on cards). */
  hideBelowXl?: boolean;
  /** Card (below `lg`) placement: "meta" = label/value pair (default), "hidden" = not on the card. */
  card?: "meta" | "hidden";
  /** Label used on the card; defaults to `header` when that is a string. */
  cardLabel?: string;
};

export type DataTableProps<T> = {
  rows: T[];
  columns: DataColumn<T>[];
  getRowId: (row: T) => string;
  /** Whole row (and card) navigates here; inner links/buttons keep working. */
  rowHref?: (row: T) => string | null | undefined;
  /** Alternative to rowHref, e.g. open an edit modal for lists without a detail page. */
  onRowClick?: (row: T) => void;
  /** Row actions: at most ONE visible button plus an ActionMenu (S18a rule). */
  rowActions?: (row: T) => ReactNode;
  /** Optional leading visual on the card header (avatar). */
  cardLeading?: (row: T) => ReactNode;
  /** Badges etc. shown under the card title. */
  cardBadges?: (row: T) => ReactNode;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  empty?: { title: string; description?: string; action?: ReactNode; icon?: ReactNode };
  skeletonRows?: number;
  /** Accessible name for the table. */
  label?: string;
  className?: string;
};

// Clicks on interactive children (and anything rendered in a portal, e.g. ActionMenu items
// or a modal opened from the row) must not trigger row navigation.
function shouldIgnoreRowClick(e: MouseEvent<HTMLElement>) {
  const target = e.target as HTMLElement;
  if (!e.currentTarget.contains(target)) return true;
  return !!target.closest("a,button,input,select,textarea,label,[role=menu],[data-row-click=ignore]");
}

function SkeletonBar({ className }: { className?: string }) {
  return <span className={clsx("block h-3.5 animate-pulse rounded-pill bg-neutral-100", className)} />;
}

/**
 * Shared list pattern (S18a): a table from `lg` (≥1024px), cards below; skeleton rows while
 * loading with no data yet, a dimmed table while refetching, an error state with Retry and
 * an empty state. Pair with `ListToolbar` above it and `Pagination` below.
 */
export default function DataTable<T>({
  rows,
  columns,
  getRowId,
  rowHref,
  onRowClick,
  rowActions,
  cardLeading,
  cardBadges,
  loading,
  error,
  onRetry,
  empty,
  skeletonRows = 5,
  label,
  className,
}: DataTableProps<T>) {
  const router = useRouter();
  const primary = columns.find((c) => c.primary) ?? columns[0];
  const metaColumns = columns.filter((c) => c !== primary && c.card !== "hidden");
  const clickable = !!rowHref || !!onRowClick;

  const activate = (row: T) => {
    const href = rowHref?.(row);
    if (href) router.push(href);
    else onRowClick?.(row);
  };
  const onClick = (row: T) => (e: MouseEvent<HTMLElement>) => {
    if (!clickable || shouldIgnoreRowClick(e)) return;
    if (e.metaKey || e.ctrlKey) {
      const href = rowHref?.(row);
      if (href) window.open(href, "_blank");
      return;
    }
    activate(row);
  };
  // Rows without a href get keyboard activation on the row itself (they have no title link).
  const onKeyDown = (row: T) => (e: KeyboardEvent<HTMLElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      activate(row);
    }
  };
  const rowKeyboardProps = (row: T) =>
    !rowHref && onRowClick ? { tabIndex: 0, onKeyDown: onKeyDown(row) } : {};

  const title = (row: T) => {
    const content = primary.cell(row);
    const href = rowHref?.(row);
    return href ? (
      <Link href={href} className="font-semibold text-neutral-900 hover:text-accent-700 focus:outline-none focus-visible:underline">
        {content}
      </Link>
    ) : (
      <span className="font-semibold text-neutral-900">{content}</span>
    );
  };

  if (error) {
    return (
      <div className={clsx("rounded-card border border-danger-50 bg-white shadow-soft", className)}>
        <EmptyState
          icon={<ExclamationTriangleIcon className="h-10 w-10 text-danger-500" />}
          title="Couldn't load this list"
          description={error}
          action={
            onRetry && (
              <Button variant="secondary" size="sm" onClick={onRetry}>
                Try again
              </Button>
            )
          }
        />
      </div>
    );
  }

  const showSkeleton = loading && rows.length === 0;

  if (!showSkeleton && rows.length === 0) {
    return (
      <div className={clsx("rounded-card border border-neutral-200 bg-white shadow-soft", className)}>
        <EmptyState title={empty?.title ?? "Nothing here yet"} description={empty?.description} action={empty?.action} icon={empty?.icon} />
      </div>
    );
  }

  const hasActions = !!rowActions;

  return (
    <div className={clsx("transition-opacity", loading && !showSkeleton && "opacity-60", className)} aria-busy={loading || undefined}>
      {/* Table: lg and up */}
      <TableContainer className="hidden lg:block">
        <Table aria-label={label}>
          <TableHead>
            <tr>
              {columns.map((col) => (
                <TableHeaderCell
                  key={col.key}
                  scope="col"
                  className={clsx(col.align === "right" && "text-right", col.hideBelowXl && "hidden xl:table-cell")}
                >
                  {col.header}
                </TableHeaderCell>
              ))}
              {hasActions && (
                <TableHeaderCell scope="col" className="text-right">
                  <span className="sr-only">Actions</span>
                </TableHeaderCell>
              )}
            </tr>
          </TableHead>
          <tbody>
            {showSkeleton
              ? Array.from({ length: skeletonRows }).map((_, i) => (
                  <TableRow key={`sk-${i}`} className="hover:bg-transparent">
                    {columns.map((col, ci) => (
                      <TableCell key={col.key} className={clsx(col.hideBelowXl && "hidden xl:table-cell")}>
                        <SkeletonBar className={ci === 0 ? "w-40" : "w-20"} />
                      </TableCell>
                    ))}
                    {hasActions && (
                      <TableCell>
                        <SkeletonBar className="ml-auto w-8" />
                      </TableCell>
                    )}
                  </TableRow>
                ))
              : rows.map((row) => (
                  <TableRow
                    key={getRowId(row)}
                    onClick={onClick(row)}
                    {...rowKeyboardProps(row)}
                    className={clsx(clickable && "cursor-pointer", "focus:outline-none focus-visible:bg-accent-50")}
                  >
                    {columns.map((col) => (
                      <TableCell
                        key={col.key}
                        className={clsx(col.align === "right" && "text-right tabular-nums", col.hideBelowXl && "hidden xl:table-cell", col.className)}
                      >
                        {col === primary ? title(row) : col.cell(row)}
                      </TableCell>
                    ))}
                    {hasActions && (
                      <TableCell className="w-px whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-2">{rowActions!(row)}</div>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
          </tbody>
        </Table>
      </TableContainer>

      {/* Cards: below lg. Two per row on tablets so 768–1023px isn't a column of wide cards. */}
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:hidden" aria-label={label}>
        {showSkeleton
          ? Array.from({ length: Math.min(skeletonRows, 4) }).map((_, i) => (
              <li key={`sk-${i}`} className="rounded-card border border-neutral-200 bg-white p-4 shadow-soft">
                <SkeletonBar className="mb-3 w-1/2" />
                <SkeletonBar className="mb-2 w-3/4" />
                <SkeletonBar className="w-1/3" />
              </li>
            ))
          : rows.map((row) => {
              const actions = rowActions?.(row);
              return (
                <li
                  key={getRowId(row)}
                  onClick={onClick(row)}
                  {...rowKeyboardProps(row)}
                  className={clsx(
                    "flex min-w-0 flex-col gap-3 rounded-card border border-neutral-200 bg-white p-4 shadow-soft transition-shadow",
                    clickable && "cursor-pointer hover:shadow-softHover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-400",
                  )}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    {cardLeading?.(row)}
                    <div className="min-w-0 flex-1">
                      <div className="break-words text-sm leading-snug">{title(row)}</div>
                      {cardBadges && <div className="mt-1.5 flex flex-wrap gap-1.5">{cardBadges(row)}</div>}
                    </div>
                    {rowHref && !actions && <ChevronRightIcon className="mt-0.5 h-5 w-5 shrink-0 text-neutral-300" aria-hidden="true" />}
                  </div>
                  {metaColumns.length > 0 && (
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                      {metaColumns.map((col) => (
                        <div key={col.key} className="min-w-0">
                          <dt className="text-xs text-neutral-500">{col.cardLabel ?? (typeof col.header === "string" ? col.header : col.key)}</dt>
                          <dd className="break-words text-neutral-800">{col.cell(row)}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  {actions && <div className="flex items-center justify-end gap-2 border-t border-neutral-100 pt-3">{actions}</div>}
                </li>
              );
            })}
      </ul>
    </div>
  );
}
