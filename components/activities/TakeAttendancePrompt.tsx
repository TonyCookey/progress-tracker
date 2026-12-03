"use client";

import { isManager } from "@/lib/roles";
import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { ClipboardDocumentCheckIcon } from "@heroicons/react/24/outline";
import Card from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";
import LinkButton from "@/components/ui/LinkButton";
import { formatDateUTC } from "@/lib/formatDate";

type WeekActivity = { id: string; name: string; type: string; date: string; isCrossBase: boolean; baseId: string | null; base?: { name: string } | null; markedCount?: number };

const day = (d: Date) => d.toISOString().slice(0, 10);

// This week = Monday..Sunday containing today (activity dates are stored as UTC midnight).
function thisWeek() {
  const now = new Date();
  const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const monday = new Date(today.getTime() - ((today.getUTCDay() + 6) % 7) * 864e5);
  const sunday = new Date(monday.getTime() + 6 * 864e5);
  return { today: day(today), from: day(monday), to: day(sunday) };
}

// Dashboard entry point (S16): this week's activities with no attendance recorded yet,
// limited to ones the leader can actually mark (own base or cross-base; SUPERADMIN all; leaders only receive their own groups' activities).
export default function TakeAttendancePrompt() {
  const { data: session } = useSession();
  const user = session?.user;
  const [items, setItems] = useState<WeekActivity[] | null>(null);
  const week = thisWeek();

  useEffect(() => {
    if (!user) return;
    fetch(`/api/activities?from=${week.from}&to=${week.to}`)
      .then((res) => (res.ok ? res.json() : []))
      .then((data: WeekActivity[]) => {
        const markable = (a: WeekActivity) => user.role === "SUPERADMIN" || !isManager(user.role) || a.isCrossBase || a.baseId === user.baseId;
        setItems((Array.isArray(data) ? data : []).filter((a) => !a.markedCount && markable(a)).sort((a, b) => a.date.localeCompare(b.date)));
      })
      .catch(() => setItems([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, week.from, week.to]);

  if (!items?.length) return null;

  return (
    <Card padded className="mt-6 p-4 md:p-5 border-warning-500/40">
      <div className="flex items-center gap-2 mb-3">
        <ClipboardDocumentCheckIcon className="h-5 w-5 text-warning-700" aria-hidden />
        <h2 className="text-base font-semibold text-neutral-900">Attendance not taken yet</h2>
        <Badge tone="warning">{items.length}</Badge>
      </div>
      <ul className="divide-y divide-neutral-100">
        {items.map((a) => (
          <li key={a.id} className="flex items-center justify-between gap-3 py-2.5">
            <div className="min-w-0">
              <p className="text-sm font-medium text-neutral-900 truncate">{a.name}</p>
              <p className="text-xs text-neutral-500">
                {day(new Date(a.date)) === week.today ? "Today" : formatDateUTC(a.date, { weekday: "short", day: "numeric", month: "short" })}
                {" · "}
                {a.isCrossBase ? "Cross base" : (a.base?.name ?? "")}
              </p>
            </div>
            <LinkButton href={`/dashboard/activities/${a.id}#register`} size="sm" className="shrink-0">
              Take attendance
            </LinkButton>
          </li>
        ))}
      </ul>
    </Card>
  );
}
