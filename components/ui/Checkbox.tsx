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
    <label htmlFor={inputId} className={clsx("flex min-h-11 md:min-h-0 cursor-pointer items-start gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-neutral-50 has-[:checked]:bg-accent-50 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60", wrapperClassName)}>
      <input
        ref={ref}
        id={inputId}
        type="checkbox"
        className={className}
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
