"use client";

import { useState } from "react";
import EditLieutenantForm from "./EditLieutenantsForm";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";

export default function EditLieutenantModal({ lieutenant, onSuccess }: { lieutenant: any; onSuccess?: () => void }) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button variant="primary" size="sm" onClick={() => setIsOpen(true)}>
        Edit
      </Button>

      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title="Edit lieutenant" size="xl">
        <EditLieutenantForm
          lieutenant={lieutenant}
          onCancel={() => setIsOpen(false)}
          onSuccess={() => {
            setIsOpen(false);
            onSuccess?.();
          }}
        />
      </Modal>
    </>
  );
}
