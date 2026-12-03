"use client";

import { ReactNode, useState } from "react";
import BasesPanel from "./BasesPanel";
import UsersSettingsTable from "./UsersSettingsTable";
import RefDataPanel from "./RefDataPanel";
import AccessPanel from "./AccessPanel";
import SegmentedToggle from "@/components/ui/SegmentedToggle";

type TabValue = "bases" | "users" | "access" | "refdata";

const tabs: { label: string; value: TabValue; panel: ReactNode }[] = [
  { label: "Bases", value: "bases", panel: <BasesPanel /> },
  { label: "Users", value: "users", panel: <UsersSettingsTable /> },
  { label: "Access", value: "access", panel: <AccessPanel /> },
  { label: "Activity & offering types", value: "refdata", panel: <RefDataPanel /> },
];

export default function SettingsTabs() {
  const [activeTab, setActiveTab] = useState<TabValue>("bases");

  return (
    <div className="space-y-6">
      <SegmentedToggle options={tabs.map(({ label, value }) => ({ label, value }))} value={activeTab} onChange={setActiveTab} />
      {tabs.find((tab) => tab.value === activeTab)?.panel}
    </div>
  );
}
