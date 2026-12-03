"use client";

import { ReactNode, useCallback, useRef, useState } from "react";
import Modal from "./Modal";
import Button from "./Button";

export interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  /** May return a promise: the confirm button shows a spinner until it settles. */
  onConfirm: () => void | Promise<unknown>;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** "danger" for deletes/destructive actions (red button), "primary" otherwise. */
  tone?: "danger" | "primary";
  /** Force the busy state from outside (e.g. when the caller tracks its own request). */
  isLoading?: boolean;
}

// Shared replacement for window.confirm (S18). Built on Modal so it gets the same
// z-index, focus trap, bottom-sheet-on-phones behaviour and close button.
export default function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "primary",
  isLoading,
}: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false);
  const loading = isLoading ?? busy;

  const confirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={loading ? () => {} : onClose} title={title} size="sm">
      {description && <div className="text-sm text-neutral-600">{description}</div>}
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onClose} disabled={loading}>
          {cancelLabel}
        </Button>
        <Button variant={tone === "danger" ? "danger" : "primary"} onClick={confirm} isLoading={loading}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

type ConfirmOptions = Omit<ConfirmDialogProps, "isOpen" | "onClose" | "onConfirm" | "isLoading">;

/**
 * Promise-style drop-in for `window.confirm`:
 *
 *   const [confirm, confirmDialog] = useConfirm();
 *   if (!(await confirm({ title: "Delete this squad?", tone: "danger", confirmLabel: "Delete" }))) return;
 *   ...
 *   return <>{...}{confirmDialog}</>;
 *
 * Resolves true on confirm, false on cancel/close. Render `confirmDialog` once in the component.
 */
export function useConfirm(): [(options: ConfirmOptions) => Promise<boolean>, ReactNode] {
  // Options are kept after closing so the title doesn't blank out during the leave transition.
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((value: boolean) => void) | null>(null);

  const settle = useCallback((value: boolean) => {
    resolver.current?.(value);
    resolver.current = null;
    setOpen(false);
  }, []);

  const confirm = useCallback((next: ConfirmOptions) => {
    resolver.current?.(false);
    setOptions(next);
    setOpen(true);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const dialog = (
    <ConfirmDialog
      isOpen={open}
      title={options?.title ?? ""}
      description={options?.description}
      confirmLabel={options?.confirmLabel}
      cancelLabel={options?.cancelLabel}
      tone={options?.tone}
      onClose={() => settle(false)}
      onConfirm={() => settle(true)}
    />
  );

  return [confirm, dialog];
}
