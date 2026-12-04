import { prisma } from "@/lib/prisma";
import { requireRole, handleApiError, ApiError } from "@/lib/auth";
import { MANAGER_ROLES } from "@/lib/roles";
import { makeLieutenant } from "@/lib/makeLieutenant";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const session = await requireRole(MANAGER_ROLES);
    const record = await prisma.newConvert.findFirst({ where: { id: params.id, deletedAt: null } });
    if (!record) throw new ApiError(404, "New convert not found");
    // "Became a lieutenant" may have been ticked by hand; only a linked record is finished.
    return await makeLieutenant(session, await req.json(), record.isCrossBase ? null : record.baseId, (tx, teenId) =>
      tx.newConvert.updateMany({ where: { id: record.id, teenId: null, deletedAt: null }, data: { teenId, becameTeen: true } }),
    );
  } catch (error) {
    return handleApiError(error);
  }
}
