import { useCallback, useEffect, useRef, useState } from "react";
import { useDebouncedValue } from "@/lib/hooks/useDebouncedValue";

/** Search + base filter + paging over an API that returns `{ data, total }`. */
export function usePagedList<T>(endpoint: string, { limit = 10, initialBaseId = "" } = {}) {
  const [rows, setRows] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearchText] = useState("");
  const [baseId, setBase] = useState(initialBaseId);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const debounced = useDebouncedValue(search);
  const request = useRef(0);

  const reload = useCallback(async () => {
    const id = ++request.current;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: String(limit), search: debounced, baseId });
      const res = await fetch(`${endpoint}?${params}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`The server answered ${res.status}.`);
      const data = await res.json();
      // A newer search or page is already on its way.
      if (id !== request.current) return;
      setRows(data.data ?? []);
      setTotal(data.total ?? 0);
    } catch (e) {
      if (id === request.current) setError(e instanceof Error ? e.message : "Network error.");
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, [endpoint, page, limit, debounced, baseId]);

  useEffect(() => {
    reload();
  }, [reload]);

  const totalPages = Math.max(1, Math.ceil(total / limit));
  // Deleting the last row of the last page steps back instead of showing an empty page.
  useEffect(() => {
    if (!loading && page > totalPages) setPage(totalPages);
  }, [loading, page, totalPages]);

  return {
    rows, total, page, setPage, totalPages, search, baseId, loading, error, reload,
    setSearch: (v: string) => (setSearchText(v), setPage(1)),
    setBaseId: (v: string) => (setBase(v), setPage(1)),
  };
}
