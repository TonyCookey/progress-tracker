import { MANAGER_ROLES } from "@/lib/roles";
import RequireRole from "@/components/auth/RequireRole";
import RecordOfferingForm from "@/components/offerings/RecordOfferingForm";

export default function CreateOfferingPage() {
  return (
    <RequireRole roles={MANAGER_ROLES}>
      <div className="px-4 md:px-5 py-4 md:py-0 space-y-5">
        <RecordOfferingForm />
      </div>
    </RequireRole>
  );
}
