"use client";

import { useRef, useState } from "react";
import { useConfirm } from "@/components/ui/ConfirmDialog";
import SegmentedToggle from "@/components/ui/SegmentedToggle";
import MonthlyReportBuilder, { ReportSelection } from "@/components/reports/MonthlyReportBuilder";
import ReportHistory from "@/components/reports/ReportHistory";
import ReportsAnalyticsOverview from "@/components/reports/ReportsAnalyticsOverview";

type Tab = "builder" | "history" | "analytics";

export default function ReportsWorkspace({ canBuild }: { canBuild: boolean }) {
  const [tab, setTab] = useState<Tab>(canBuild ? "builder" : "analytics");
  const [selection, setSelection] = useState<ReportSelection | undefined>();
  const [opened, setOpened] = useState(0);
  const dirty = useRef(false);
  const [confirm, confirmDialog] = useConfirm();
  const [refreshKey, setRefreshKey] = useState(0);

  const options: { label: string; value: Tab }[] = canBuild
    ? [
        { label: "Monthly report", value: "builder" },
        { label: "Past reports", value: "history" },
        { label: "Analytics", value: "analytics" },
      ]
    : [{ label: "Analytics", value: "analytics" }];

  return (
    <div className="space-y-6">
      {options.length > 1 && <SegmentedToggle options={options} value={tab} onChange={setTab} />}

      {/* Stays mounted behind the other tabs so unsaved writing isn't lost. */}
      {canBuild && (
        <div hidden={tab !== "builder"}>
        <MonthlyReportBuilder
          key={opened}
          initial={selection}
          onSaved={() => setRefreshKey((k) => k + 1)}
          onDirtyChange={(d) => (dirty.current = d)}
        />
        </div>
      )}
      {tab === "history" && canBuild && (
        <ReportHistory
          refreshKey={refreshKey}
          onOpen={async (s) => {
            if (dirty.current && !(await confirm({ title: "Leave without saving?", description: "The report you were editing has unsaved changes.", confirmLabel: "Leave", tone: "danger" }))) return;
            setOpened((n) => n + 1);
            setSelection(s);
            setTab("builder");
          }}
        />
      )}
      {tab === "analytics" && <ReportsAnalyticsOverview />}
      {confirmDialog}
    </div>
  );
}
