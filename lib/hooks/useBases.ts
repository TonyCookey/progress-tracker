import { useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";

export type BaseOption = { id: string; name: string };

/** Bases the signed-in person may file records under: all for a Super Admin, else their own. */
export function useBases() {
  const user = useSession().data?.user;
  const isSuperAdmin = user?.role === "SUPERADMIN";
  const [all, setAll] = useState<BaseOption[]>([]);

  useEffect(() => {
    let live = true;
    fetch("/api/bases")
      .then((res) => (res.ok ? res.json() : []))
      .then((list) => live && setAll(Array.isArray(list) ? list : []))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  // Stable between renders: forms re-apply their saved base whenever this list changes.
  const bases = useMemo(() => (isSuperAdmin ? all : all.filter((b) => b.id === user?.baseId)), [all, isSuperAdmin, user?.baseId]);

  return { bases, isSuperAdmin, ownBaseId: user?.baseId ?? "" };
}
