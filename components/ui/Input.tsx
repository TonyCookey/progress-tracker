import { InputHTMLAttributes, ReactNode, forwardRef } from "react";
import clsx from "clsx";
import { FieldLabel, FieldMessage, describedBy } from "./Field";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: ReactNode;
  pill?: boolean;
  /** Shows a required marker (*) and sets aria-required; validation stays with the form. */
  isRequired?: boolean;
  /** Classes for the outer wrapper, e.g. "md:col-span-2" inside a FormSection grid. */
  wrapperClassName?: string;
  /** Element pinned inside the left edge of the field (e.g. a search icon). */
  leading?: ReactNode;
  /** Element pinned inside the right edge of the field (e.g. a show-password button). */
  trailing?: ReactNode;
}

const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, pill, isRequired, wrapperClassName, leading, trailing, className, id, ...props }, ref) => {
    const inputId = id ?? props.name;
    const msgId = describedBy(inputId, error, hint);
    return (
      <div className={clsx("w-full min-w-0", wrapperClassName)}>
        {label && (
          <FieldLabel htmlFor={inputId} isRequired={isRequired}>
            {label}
          </FieldLabel>
        )}
        <div className="relative">
          {leading && <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-neutral-400">{leading}</div>}
          <input
            ref={ref}
            id={inputId}
            className={clsx(
              "w-full border bg-white px-3 py-2 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-accent-400 focus:border-accent-500 transition-colors min-h-11 md:min-h-0 disabled:bg-neutral-50 disabled:text-neutral-500",
              pill ? "rounded-pill" : "rounded-lg",
              error ? "border-danger-500" : "border-neutral-300",
              leading && "pl-9",
              className,
            )}
            aria-invalid={!!error}
            aria-required={isRequired || undefined}
            aria-describedby={msgId}
            {...props}
          />
          {trailing && <div className="absolute inset-y-0 right-0 flex items-center">{trailing}</div>}
        </div>
        <FieldMessage id={msgId} error={error} hint={hint} />
      </div>
    );
  },
);
Input.displayName = "Input";

export default Input;

/** Phone field: tel keyboard on phones, browser autofill hint. Same props as Input. */
export const PhoneInput = forwardRef<HTMLInputElement, Omit<InputProps, "type">>((props, ref) => (
  <Input ref={ref} type="tel" inputMode="tel" autoComplete="tel" {...props} />
));
PhoneInput.displayName = "PhoneInput";
