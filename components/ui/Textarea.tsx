import { ReactNode, TextareaHTMLAttributes, forwardRef } from "react";
import clsx from "clsx";
import { FieldLabel, FieldMessage, describedBy } from "./Field";

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: ReactNode;
  isRequired?: boolean;
  wrapperClassName?: string;
}

const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(({ label, error, hint, isRequired, wrapperClassName, className, id, ...props }, ref) => {
  const textareaId = id ?? props.name;
  const msgId = describedBy(textareaId, error, hint);
  return (
    <div className={clsx("w-full min-w-0", wrapperClassName)}>
      {label && (
        <FieldLabel htmlFor={textareaId} isRequired={isRequired}>
          {label}
        </FieldLabel>
      )}
      <textarea
        ref={ref}
        id={textareaId}
        className={clsx(
          "w-full border rounded-lg bg-white px-3 py-2 text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-accent-400 focus:border-accent-500 transition-colors",
          error ? "border-danger-500" : "border-neutral-300",
          className,
        )}
        aria-invalid={!!error}
        aria-required={isRequired || undefined}
        aria-describedby={msgId}
        {...props}
      />
      <FieldMessage id={msgId} error={error} hint={hint} />
    </div>
  );
});
Textarea.displayName = "Textarea";

export default Textarea;
