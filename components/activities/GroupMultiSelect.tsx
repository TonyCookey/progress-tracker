"use client";

import { useEffect } from "react";
import MultiSelect from "@/components/ui/MultiSelect";

export type GroupLite = { id: string; name: string; baseId: string; base?: { name: string } | null };

// Multi-select for the platoons or squads an activity is for. Only offers groups from
// the activity's base (a cross-base activity can pick from every base, labelled).
export default function GroupMultiSelect({
  id,
  label,
  hint,
  error,
  groups,
  baseId,
  value,
  onChange,
  onBlur,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  groups: GroupLite[];
  baseId: string;
  value: string[] | undefined;
  onChange: (ids: string[]) => void;
  onBlur?: () => void;
}) {
  const crossBase = baseId === "cross-base";
  const options = groups
    .filter((g) => crossBase || g.baseId === baseId)
    .map((g) => ({ value: g.id, label: crossBase && g.base?.name ? `${g.name} · ${g.base.name}` : g.name }));

  // Switching the activity's base drops groups from the old base (the API would reject them).
  useEffect(() => {
    if (crossBase || !baseId || !groups.length || !value?.length) return;
    const kept = value.filter((id) => groups.find((g) => g.id === id)?.baseId === baseId);
    if (kept.length !== value.length) onChange(kept);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseId, groups]);

  return (
    <MultiSelect
      id={id}
      label={label}
      hint={hint}
      error={error}
      options={options}
      value={value}
      onChange={onChange}
      onBlur={onBlur}
      isDisabled={!baseId}
      placeholder={baseId ? "None chosen" : "Choose a base first"}
      emptyText={crossBase ? "No groups found" : "None in this base"}
    />
  );
}
