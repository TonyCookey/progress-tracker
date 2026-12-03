import { isManager } from "@/lib/roles";
import RequireAuth from "@/components/auth/RequireAuth";
import CreateGroupModal from "@/components/groups/CreateGroupModal";
import GroupDirectory from "@/components/groups/GroupDirectory";
import { getGroups } from "@/lib/groups";
import { getBases } from "@/lib/bases";
import { getUsers } from "@/lib/users";
import PageHeader from "@/components/ui/PageHeader";
import { requirePageSession } from "@/lib/auth";
import { readScope } from "@/lib/access";

export const dynamic = "force-dynamic";

export default async function PlatoonsPage({ searchParams }: { searchParams: { baseId?: string } }) {
  const session = await requirePageSession();
  if (session.user.mustChangePassword) return null; // layout shows the change-password screen
  const scope = await readScope(session);
  const [platoons, bases, leaders] = await Promise.all([getGroups("PLATOON", scope), getBases(), getUsers(scope)]);
  const platoonMembers = (g: (typeof platoons)[number]) => ({ ...g, _count: { teens: g._count.teens } });

  return (
    <RequireAuth>
      <div className="p-4 md:p-6">
        <PageHeader title="Platoons" />
        <GroupDirectory
          groups={platoons.map(platoonMembers)}
          bases={[...bases].sort((a, b) => a.name.localeCompare(b.name))}
          baseId={searchParams.baseId}
          basePath="/dashboard/platoons"
          noun="platoon"
          actions={isManager(session.user.role) ? <CreateGroupModal bases={scope.superadmin ? bases : bases.filter((b) => b.id === scope.ownBaseId)} leaders={leaders} type="PLATOON" /> : undefined}
        />
      </div>
    </RequireAuth>
  );
}
