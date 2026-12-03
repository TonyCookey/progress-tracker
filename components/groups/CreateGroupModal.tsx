"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PlusIcon } from "@heroicons/react/24/outline";
import GroupForm from "./GroupForm";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";

export default function CreateGroupModal({ type }: { type: "PLATOON" | "SQUAD" }) {
  const [isOpen, setIsOpen] = useState(false);
  const router = useRouter();
  const noun = type === "PLATOON" ? "platoon" : "squad";

  return (
    <>
      <Button onClick={() => setIsOpen(true)} leftIcon={<PlusIcon className="h-4 w-4" />}>
        Create {noun}
      </Button>
      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title={`Create ${noun}`} size="lg">
        <GroupForm
          type={type}
          onCancel={() => setIsOpen(false)}
          onSuccess={() => {
            setIsOpen(false);
            router.refresh();
          }}
        />
      </Modal>
    </>
  );
}
