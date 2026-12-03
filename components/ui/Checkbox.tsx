import { InputHTMLAttributes, ReactNode, forwardRef } from "react";
import clsx from "clsx";

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: ReactNode;
  hint?: ReactNode;
  wrapperClassName?: string;
}

// Labelled checkbox with a full-row hit area (44px on touch), for boolean form fields.
const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(({ label, hint, wrapperClassName, className, id, ...props }, ref) => {
  const inputId = id ?? props.name;
  return (
    <label htmlFor={inputId} className={clsx("flex min-h-11 md:min-h-0 cursor-pointer items-start gap-3 rounded-lg py-1", wrapperClassName)}>
      <input
        ref={ref}
        id={inputId}
        type="checkbox"
        className={clsx("mt-0.5 h-4 w-4 shrink-0 rounded border-neutral-300 accent-accent-500 focus:ring-2 focus:ring-accent-400", className)}
        {...props}
      />
      <span className="min-w-0">
        <span className="block text-sm font-medium text-neutral-800">{label}</span>
        {hint && <span className="block text-xs text-neutral-500">{hint}</span>}
      </span>
    </label>
  );
});
Checkbox.displayName = "Checkbox";

export default Checkbox;
