import { ReactNode } from "react";
import clsx from "clsx";
import Button from "./Button";

/**
 * Shared form layout (S18b):
 *
 *   <form onSubmit={...} noValidate>
 *     <FormSection title="Personal details" description="…">
 *       <Input label="Full name" isRequired error={errors.name?.message} {...register("name")} />
 *       <Input label="Address" wrapperClassName="md:col-span-2" {...register("address")} />
 *     </FormSection>
 *     <FormActions onCancel={onCancel} submitLabel="Save" isSubmitting={loading} sticky />
 *   </form>
 *
 * Sections stack with a divider; each is a 1-column grid that becomes 2 columns from `md`.
 * Use `wrapperClassName="md:col-span-2"` on a field to span the full width.
 */
export function FormSection({
  title,
  description,
  children,
  columns = 2,
  className,
}: {
  title?: string;
  description?: ReactNode;
  children: ReactNode;
  columns?: 1 | 2;
  className?: string;
}) {
  return (
    <fieldset className={clsx("min-w-0 border-t border-neutral-100 pt-5 first:border-t-0 first:pt-0", className)}>
      {title && <legend className="float-left w-full text-sm font-semibold text-neutral-900">{title}</legend>}
      {description && <p className="clear-left pt-0.5 text-xs text-neutral-500">{description}</p>}
      <div className={clsx("clear-left grid grid-cols-1 gap-x-5 gap-y-4", title || description ? "pt-3" : "", columns === 2 && "md:grid-cols-2")}>
        {children}
      </div>
    </fieldset>
  );
}

/** Stack of FormSections with consistent spacing. */
export function FormBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={clsx("space-y-5", className)}>{children}</div>;
}

/**
 * Save/Cancel row. `sticky` pins it to the bottom of a Modal's scrolling body (bleeds to the
 * modal edges with a top border) so the buttons are always reachable on long forms.
 */
export function FormActions({
  submitLabel = "Save",
  submittingLabel,
  isSubmitting,
  onCancel,
  cancelLabel = "Cancel",
  sticky,
  disabled,
  children,
}: {
  submitLabel?: string;
  submittingLabel?: string;
  isSubmitting?: boolean;
  onCancel?: () => void;
  cancelLabel?: string;
  sticky?: boolean;
  disabled?: boolean;
  /** Extra controls on the left (e.g. a "Delete" link). */
  children?: ReactNode;
}) {
  return (
    <div
      className={clsx(
        "flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end",
        sticky
          ? "sticky -bottom-5 z-10 -mx-5 -mb-5 mt-6 border-t border-neutral-100 bg-white/95 px-5 py-3 backdrop-blur sm:-mx-6 sm:px-6"
          : "mt-6 border-t border-neutral-100 pt-4",
      )}
    >
      {children && <div className="sm:mr-auto">{children}</div>}
      {onCancel && (
        <Button type="button" variant="secondary" onClick={onCancel} disabled={isSubmitting}>
          {cancelLabel}
        </Button>
      )}
      <Button type="submit" isLoading={isSubmitting} disabled={disabled}>
        {isSubmitting && submittingLabel ? submittingLabel : submitLabel}
      </Button>
    </div>
  );
}
