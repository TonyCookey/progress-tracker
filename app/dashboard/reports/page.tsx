import { isManager } from "@/lib/roles";
import RequireAuth from "@/components/auth/RequireAuth";
import ReportsWorkspace from "@/components/reports/ReportsWorkspace";
import PageHeader from "@/components/ui/PageHeader";
import { requirePageSession } from "@/lib/auth";

export default async function MonthlyReportPage() {
  const session = await requirePageSession();
  // The report builder/history APIs are managers only (lib/roles.ts); other roles get analytics.
  const canBuild = isManager(session.user.role);

  return (
    <RequireAuth>
      <div className="p-4 md:p-6">
        <PageHeader title="Reports" description="Build the monthly base report, download past reports, and dig into attendance." />
        <ReportsWorkspace canBuild={canBuild} />
      </div>
    </RequireAuth>
  );
}
