"use client";

import Select from "react-select";
import { FieldLabel, FieldMessage } from "./Field";
import { selectStyles } from "./Select";

type Option = { value: string; label: string };

/** Labelled multi-select (react-select) matching the other fields. */
export default function MultiSelect({
  id,
  label,
  options,
  value,
  onChange,
  onBlur,
  placeholder = "None",
  emptyText = "Nothing to choose",
  hint,
  error,
  isDisabled,
  wrapperClassName,
}: {
  id: string;
  label: string;
  options: Option[];
  value: string[] | undefined;
  onChange: (ids: string[]) => void;
  onBlur?: () => void;
  placeholder?: string;
  emptyText?: string;
  hint?: string;
  error?: string;
  isDisabled?: boolean;
  wrapperClassName?: string;
}) {
  return (
    <div className={`min-w-0 ${wrapperClassName ?? ""}`}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select<Option, true>
        inputId={id}
        instanceId={id}
        isMulti
        isDisabled={isDisabled}
        options={options}
        placeholder={placeholder}
        classNamePrefix="react-select"
        styles={selectStyles}
        value={options.filter((o) => value?.includes(o.value))}
        onChange={(picked) => onChange(picked.map((o) => o.value))}
        onBlur={onBlur}
        noOptionsMessage={() => emptyText}
      />
      <FieldMessage error={error} hint={hint} />
    </div>
  );
}
