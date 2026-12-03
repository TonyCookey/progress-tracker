import { PlusIcon } from "@heroicons/react/24/outline";
import { MANAGER_ROLES } from "@/lib/roles";
import RequireRole from "@/components/auth/RequireRole";
import OfferingsTable from "@/components/offerings/OfferingsTable";
import OfferingsAnalytics from "@/components/offerings/OfferingsAnalytics";
import LinkButton from "@/components/ui/LinkButton";
import PageHeader from "@/components/ui/PageHeader";

export default function OfferingsPage() {
  return (
    <RequireRole roles={MANAGER_ROLES}>
      <div className="p-4 md:p-6">
        <PageHeader
          title="Offerings"
          description="Giving trends and every offering recorded in the app."
          actions={<LinkButton href="/dashboard/offerings/create" leftIcon={<PlusIcon className="h-4 w-4" />}>Record offering</LinkButton>}
        />
        <OfferingsAnalytics />
        <section className="mt-10">
          <h2 className="text-lg font-semibold text-neutral-900 mb-4">Recorded offerings</h2>
          <OfferingsTable />
        </section>
      </div>
    </RequireRole>
  );
}
