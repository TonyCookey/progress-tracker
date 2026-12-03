"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import HouseholdForm from "./HouseholdForm";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import { PlusIcon } from "@heroicons/react/24/outline";

export default function CreateHouseholdModal({ bases }: { bases: { id: string; name: string }[] }) {
  const [isOpen, setIsOpen] = useState(false);
  const router = useRouter();

  return (
    <>
      <Button onClick={() => setIsOpen(true)} leftIcon={<PlusIcon className="h-4 w-4" />}>
        Create household
      </Button>

      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title="Create household" size="lg">
        {/* Straight to the new household, where its lieutenants are added. */}
        <HouseholdForm bases={bases} onCancel={() => setIsOpen(false)} onSuccess={(id) => router.push(`/dashboard/households/${id}`)} />
      </Modal>
    </>
  );
}
