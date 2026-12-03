// app/api/generals/route.ts
import { NextResponse } from "next/server";
import { Prisma, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireSession, requireRole, handleApiError, ApiError } from "@/lib/auth";
import { ROLES, type Role } from "@/lib/roles";
import { generateTempPassword } from "@/lib/tempPassword";
import { updateGeneralSchema } from "@/lib/validation/general";
import { parseOrThrow } from "@/lib/validation/parse";
import bcrypt from "bcrypt";
import { notDeleted } from "@/lib/softDelete";
import { safeUserSelect } from "@/lib/users";
import { readScope, listBaseId, allowArchived } from "@/lib/access";

// Reads the session (headers), so it must never be prerendered at build time.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const session = await requireSession();
    const scope = await readScope(session);

    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page") ?? "1") || 1);
    const limit = Math.min(1000, Math.max(1, parseInt(searchParams.get("limit") ?? "10") || 10));
    const skip = (page - 1) * limit;
    const includeArchived = allowArchived(scope, searchParams.get("includeArchived"));
    const roleParam = searchParams.get("role");
    const role = roleParam && ROLES.includes(roleParam as Role) ? (roleParam as UserRole) : undefined;
    // Restricted callers are pinned to their own base (lib/access.ts).
    const baseId = listBaseId(scope, searchParams.get("baseId"));
    const search = searchParams.get("search")?.trim();
    const where: Prisma.UserWhereInput = {
      ...notDeleted(includeArchived),
      role,
      baseId,
      ...(search
        ? { OR: [{ name: { contains: search, mode: "insensitive" } }, { email: { contains: search, mode: "insensitive" } }] }
        : {}),
    };

    const [generals, count] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        select: safeUserSelect,
        orderBy: { name: "asc" },
      }),
      prisma.user.count({ where }),
    ]);

    return NextResponse.json({
      generals,
      total: count,
      totalPages: Math.ceil(count / limit),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

// Creates a leader account with a one-time temporary password (returned once, never
// stored in plain text); they must set their own at first sign-in. Replaces /auth/register.
export async function POST(req: Request) {
  try {
    await requireRole(["SUPERADMIN"]);
    const data = parseOrThrow(updateGeneralSchema, await req.json().catch(() => null));

    if (!(await prisma.base.findUnique({ where: { id: data.baseId }, select: { id: true } }))) {
      throw new ApiError(400, "Base not found", { baseId: ["Base not found"] });
    }
    const duplicate = await prisma.user.findFirst({
      where: { OR: [{ email: { equals: data.email, mode: "insensitive" } }, { username: data.username }] },
      select: { username: true },
    });
    if (duplicate) {
      const field = duplicate.username === data.username ? "username" : "email";
      throw new ApiError(400, `That ${field} is already in use`, { [field]: [`That ${field} is already in use`] });
    }

    const tempPassword = generateTempPassword();
    const user = await prisma.user.create({
      data: { ...data, gender: data.gender || null, password: await bcrypt.hash(tempPassword, 10), mustChangePassword: true },
      select: safeUserSelect,
    });
    return NextResponse.json({ user, tempPassword }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
