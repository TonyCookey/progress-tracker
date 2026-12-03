"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import HouseholdForm, { HouseholdFormRecord } from "./HouseholdForm";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import LoadingSpinner from "@/components/common/LoadingSpinner";
import { useToast } from "@/components/ui/Toast";

export default function EditHouseholdModal({ household, onSuccess }: { household: HouseholdFormRecord; onSuccess: () => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const [bases, setBases] = useState<{ id: string; name: string }[] | null>(null);
  const user = useSession().data?.user;
  const toast = useToast();

  useEffect(() => {
    if (!isOpen || bases) return;
    fetch("/api/bases")
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((all: { id: string; name: string }[]) => setBases(user?.role === "SUPERADMIN" ? all : all.filter((b) => b.id === user?.baseId)))
      .catch(() => {
        toast.error("Couldn't load the form. Try again.");
        setIsOpen(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, bases]);

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setIsOpen(true)}>
        Edit
      </Button>

      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title="Edit household" size="lg">
        {bases ? (
          <HouseholdForm
            household={household}
            bases={bases}
            onCancel={() => setIsOpen(false)}
            onSuccess={() => {
              setIsOpen(false);
              onSuccess();
            }}
          />
        ) : (
          <LoadingSpinner />
        )}
      </Modal>
    </>
  );
}
