import { MANAGER_ROLES } from "@/lib/roles";
import RequireRole from "@/components/auth/RequireRole";
import BulkTeenUploadForm from "@/components/lieutenants/BulkUploadForm";
import BackLink from "@/components/ui/BackLink";
import PageHeader from "@/components/ui/PageHeader";

export default function ReportsPage() {
  return (
    <RequireRole roles={MANAGER_ROLES}>
      <div className="mx-auto max-w-2xl p-4 md:p-6">
        <div className="mb-3">
          <BackLink href="/dashboard/lieutenants">Lieutenants</BackLink>
        </div>
        <PageHeader title="Bulk upload lieutenants" />
        <BulkTeenUploadForm />
      </div>
    </RequireRole>
  );
}
