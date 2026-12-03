import RequireAuth from "@/components/auth/RequireAuth";
import BirthdayTabs from "@/components/birthdays/BirthdaysTabs";
import { getUpcomingBirthdays } from "@/lib/getUpcomingBirthdays";
import PageHeader from "@/components/ui/PageHeader";
import { requirePageSession } from "@/lib/auth";
import { readScope } from "@/lib/access";

export const dynamic = "force-dynamic";

export default async function BirthdaysPage() {
  const session = await requirePageSession();
  if (session.user.mustChangePassword) return null; // layout shows the change-password screen
  const { generals, teens, anniversaries } = await getUpcomingBirthdays(await readScope(session));

  return (
    <RequireAuth>
      <div className="p-4 md:p-6">
        <PageHeader title="Upcoming Celebrations 🎉" />
        <BirthdayTabs generals={generals as any[]} teens={teens as any[]} anniversaries={anniversaries as any[]} />
      </div>
    </RequireAuth>
  );
}
