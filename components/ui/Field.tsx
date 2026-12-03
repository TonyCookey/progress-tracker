import { ReactNode } from "react";

// Label + help/error line shared by Input, Select, Textarea and Checkbox so every field
// renders the same required marker, hint and inline error (S18b).
export function FieldLabel({ htmlFor, children, isRequired }: { htmlFor?: string; children: ReactNode; isRequired?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="block text-sm font-medium text-neutral-700 mb-1">
      {children}
      {isRequired && (
        <span className="ml-0.5 text-danger-500" aria-hidden="true">
          *
        </span>
      )}
    </label>
  );
}

export function FieldMessage({ id, error, hint }: { id?: string; error?: string; hint?: ReactNode }) {
  if (error)
    return (
      <p id={id} className="mt-1 text-xs text-danger-500" role="alert">
        {error}
      </p>
    );
  if (hint)
    return (
      <p id={id} className="mt-1 text-xs text-neutral-500">
        {hint}
      </p>
    );
  return null;
}

export function describedBy(id: string | undefined, error?: string, hint?: ReactNode) {
  return id && (error || hint) ? `${id}-msg` : undefined;
}
