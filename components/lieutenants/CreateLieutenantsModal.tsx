"use client";

import { useState } from "react";
import { PlusIcon } from "@heroicons/react/24/outline";
import CreateLieutenantForm from "./CreateLieutenantsForm";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";

export default function CreateLieutenantModal({ onCreated }: { onCreated?: () => void }) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button variant="primary" onClick={() => setIsOpen(true)} leftIcon={<PlusIcon className="h-4 w-4" />}>
        Add lieutenant
      </Button>

      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title="Add lieutenant" size="xl">
        <CreateLieutenantForm
          onCancel={() => setIsOpen(false)}
          onSuccess={() => {
            setIsOpen(false);
            onCreated?.();
          }}
        />
      </Modal>
    </>
  );
}
