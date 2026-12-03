"use client";

import { useState } from "react";
import { signOut } from "next-auth/react";
import Modal from "@/components/ui/Modal";
import PasswordInput from "@/components/ui/PasswordInput";
import { FormActions } from "@/components/ui/Form";

/** Changes the signed-in person's own password, then signs them out to use the new one. */
export default function ChangePasswordModal({ userId, isOpen, onClose }: Readonly<{ userId: string; isOpen: boolean; onClose: () => void }>) {
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const close = () => {
    if (saving) return;
    setOldPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setShow(false);
    setError("");
    onClose();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!oldPassword) return setError("Enter your current password.");
    if (newPassword.length < 8) return setError("Use at least 8 characters for the new password.");
    if (newPassword !== confirmPassword) return setError("The new passwords don't match.");
    if (newPassword === oldPassword) return setError("Choose a password different from the current one.");
    setSaving(true);
    try {
      const res = await fetch(`/api/generals/${userId}/change-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ oldPassword, newPassword }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.message || "Couldn't update your password.");
        return;
      }
      await signOut({ callbackUrl: "/auth/login" });
    } catch {
      setError("Couldn't reach the server. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const shared = { revealed: show, onRevealedChange: setShow };
  return (
    <Modal isOpen={isOpen} onClose={close} title="Change password" size="md">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <PasswordInput id="oldPassword" label="Current password" autoComplete="current-password" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} {...shared} />
        <PasswordInput id="newPassword" label="New password" hint="At least 8 characters" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} {...shared} />
        <PasswordInput id="confirmPassword" label="Confirm new password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} {...shared} />
        {error && (
          <p className="text-sm text-danger-500" role="alert">
            {error}
          </p>
        )}
        <p className="text-xs text-neutral-500">You&apos;ll be signed out to sign in with the new password.</p>
        <FormActions onCancel={close} isSubmitting={saving} submitLabel="Change password" submittingLabel="Saving…" />
      </form>
    </Modal>
  );
}
