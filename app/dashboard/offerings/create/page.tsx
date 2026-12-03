import { MANAGER_ROLES } from "@/lib/roles";
import RequireRole from "@/components/auth/RequireRole";
import RecordOfferingForm from "@/components/offerings/RecordOfferingForm";

export default function CreateOfferingPage() {
  return (
    <RequireRole roles={MANAGER_ROLES}>
      <RecordOfferingForm />
    </RequireRole>
  );
}
