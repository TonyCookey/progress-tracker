import { MANAGER_ROLES } from "@/lib/roles";
import RequireRole from "@/components/auth/RequireRole";
import NewConvertsTable from "@/components/newConverts/NewConvertsTable";
import NewConvertsFunnelChart from "@/components/newConverts/NewConvertsFunnelChart";
import PageHeader from "@/components/ui/PageHeader";

export default function NewConvertsPage() {
  return (
    <RequireRole roles={MANAGER_ROLES}>
      <div className="p-4 md:p-6">
        <PageHeader title="New Converts" />
        <NewConvertsFunnelChart />
        <NewConvertsTable />
      </div>
    </RequireRole>
  );
}
