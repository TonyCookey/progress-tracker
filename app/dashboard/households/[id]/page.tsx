"use client";

import { useSession } from "next-auth/react";
import { isManager } from "@/lib/roles";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import EditHouseholdModal from "@/components/households/EditHouseholdModal";
import LoadFailed from "@/components/ui/LoadFailed";
import Card from "@/components/ui/Card";
import Badge from "@/components/ui/Badge";
import Avatar from "@/components/ui/Avatar";
import ActionMenu from "@/components/ui/ActionMenu";
import AddMembersModal from "@/components/groups/AddMembersModal";
import ContactList from "@/components/households/ContactList";
import type { HouseholdContact } from "@/components/households/HouseholdForm";
import { ArrowLeftIcon, TrashIcon } from "@heroicons/react/24/outline";
import { useToast } from "@/components/ui/Toast";
import { useConfirm } from "@/components/ui/ConfirmDialog";

type Household = {
  id: string;
  name: string;
  address: string | null;
  contacts: HouseholdContact[];
  baseId?: string;
  base: { id: string; name: string } | null;
  teens: { id: string; name: string; rank: string }[];
};

export default function HouseholdDetailsPage() {
  const { id } = useParams();
  const router = useRouter();
  const user = useSession().data?.user;
  const toast = useToast();
  const [confirm, confirmDialog] = useConfirm();
  const [household, setHousehold] = useState(null as Household | null);
  const [failed, setFailed] = useState<"missing" | "error" | null>(null);

  async function fetchHousehold() {
    const res = await fetch(`/api/households/${id}`, { cache: "no-store" });
    if (!res.ok) return setFailed(res.status === 404 ? "missing" : "error");
    const data = await res.json();
    if (!data) {
      console.error("No data found");
      return;
    }

    setHousehold({ ...data, baseId: data.base?.id });
  }

  useEffect(() => {
    fetchHousehold();
  }, [id]);

  const handleDelete = async () => {
    if (!household) return;
    const ok = await confirm({ title: "Delete this household?", description: "It will be archived and kept in past reports. A household that still has lieutenants can't be deleted - move them first.", confirmLabel: "Delete", tone: "danger" });
    if (!ok) return;

    const res = await fetch(`/api/households/${household.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      toast.error(data.error || "Failed to delete household");
      return;
    }
    toast.success("Household deleted successfully");
    setTimeout(() => router.push("/dashboard/households"), 800);
  };

  if (!household && failed)
    return (
      <LoadFailed
        message={failed === "missing" ? "This household doesn't exist or isn't one of yours." : "Couldn't load this household."}
        backHref="/dashboard/households"
        backLabel="Households"
        onRetry={failed === "error" ? fetchHousehold : undefined}
      />
    );
  if (!household) return <LoadingSpinner />;

  // A base-less household is shared, so only a Super Admin edits it.
  const canEdit = user?.role === "SUPERADMIN" || (isManager(user?.role) && household.baseId === user?.baseId);

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href="/dashboard/households" className="inline-flex items-center gap-1.5 text-sm text-neutral-500 hover:text-neutral-900">
          <ArrowLeftIcon className="h-4 w-4" /> Households
        </Link>
        <div className="flex items-center gap-2">
          {canEdit && <EditHouseholdModal household={household} onSuccess={fetchHousehold} />}
          {user?.role === "SUPERADMIN" && (
            <ActionMenu items={[{ label: "Delete household", icon: TrashIcon, tone: "danger", onClick: handleDelete }]} />
          )}
        </div>
      </div>

      <Card className="mb-6">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-extrabold text-neutral-900">{household.name}</h1>
          <Badge tone="accent">{household.base?.name ?? "No base"}</Badge>
        </div>
        <p className="mt-1 text-sm text-neutral-600">{household.address || "No address yet"}</p>
      </Card>

      <Card className="mb-6">
        <h2 className="mb-1 text-lg font-semibold">Contacts</h2>
        {household.contacts.length ? (
          <ContactList contacts={household.contacts} />
        ) : (
          <p className="text-sm text-neutral-500">No contacts yet.{canEdit && " Use Edit to add a parent or guardian."}</p>
        )}
      </Card>

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            Lieutenants <Badge tone="accent">{household.teens.length}</Badge>
          </h2>
          {isManager(user?.role) && (
            <AddMembersModal endpoint={`/api/households/${household.id}/members`} name={household.name} kind="household" onAdded={fetchHousehold} />
          )}
        </div>
        {household.teens?.length ? (
          <ul className="divide-y divide-neutral-200">
            {household.teens.map((teen) => (
              <Link href={`/dashboard/lieutenants/${teen.id}`} key={teen.id} className="block hover:bg-accent-50 rounded-lg px-1">
                <li className="flex items-center gap-4 py-3">
                  <Avatar name={teen.name ?? "?"} size="sm" />
                  <div>
                    <p className="font-medium text-neutral-900 text-sm">{teen.name}</p>
                    <p className="text-xs text-neutral-500">{teen.rank}</p>
                  </div>
                </li>
              </Link>
            ))}
          </ul>
        ) : (
          <p className="text-neutral-500">Nobody has been added to this household yet.</p>
        )}
      </Card>
      {confirmDialog}
    </div>
  );
}
