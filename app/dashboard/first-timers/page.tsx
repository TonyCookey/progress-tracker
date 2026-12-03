import { MANAGER_ROLES } from "@/lib/roles";
import RequireRole from "@/components/auth/RequireRole";
import FirstTimersTable from "@/components/firstTimers/FirstTimersTable";
import PageHeader from "@/components/ui/PageHeader";

export default function FirstTimersPage() {
  return (
    <RequireRole roles={MANAGER_ROLES}>
      <div className="p-4 md:p-6">
        <PageHeader title="First Timers" />
        <FirstTimersTable />
      </div>
    </RequireRole>
  );
}
