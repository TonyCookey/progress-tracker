"use client";

import { useState } from "react";
import GroupForm, { GroupRecord } from "./GroupForm";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";

export default function EditGroupModal({ group, onSuccess }: { group: GroupRecord; onSuccess: () => void }) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setIsOpen(true)}>
        Edit
      </Button>
      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title={`Edit ${group.type === "PLATOON" ? "platoon" : "squad"}`} size="lg">
        <GroupForm
          group={group}
          type={group.type}
          onCancel={() => setIsOpen(false)}
          onSuccess={() => {
            setIsOpen(false);
            onSuccess();
          }}
        />
      </Modal>
    </>
  );
}
