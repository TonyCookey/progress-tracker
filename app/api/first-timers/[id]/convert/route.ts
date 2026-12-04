import { prisma } from "@/lib/prisma";
import { requireRole, handleApiError, ApiError } from "@/lib/auth";
import { MANAGER_ROLES } from "@/lib/roles";
import { makeLieutenant } from "@/lib/makeLieutenant";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await requireRole(MANAGER_ROLES);
    const record = await prisma.firstTimer.findFirst({ where: { id: params.id, deletedAt: null } });
    if (!record) throw new ApiError(404, "First timer not found");
    return await makeLieutenant(session, await req.json(), record.baseId, (tx, teenId) =>
      tx.firstTimer.updateMany({ where: { id: record.id, teenId: null, deletedAt: null }, data: { teenId } }),
    );
  } catch (error) {
    return handleApiError(error);
  }
}
