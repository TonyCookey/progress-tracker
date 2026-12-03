import { NextResponse } from "next/server";
import bcrypt from "bcrypt";
import { prisma } from "@/lib/prisma";
import { requireSession, handleApiError, ApiError } from "@/lib/auth";
import { updateProfileSchema } from "@/lib/validation/profile";
import { parseOrThrow } from "@/lib/validation/parse";
import { normalizeEmail, safeUserSelect } from "@/lib/users";

export const dynamic = "force-dynamic";

const fieldError = (field: string, message: string) => new ApiError(400, message, { [field]: [message] });

/** The signed-in person's own account. */
export async function GET() {
  try {
    const session = await requireSession();
    return NextResponse.json(await prisma.user.findUniqueOrThrow({ where: { id: session.user.id }, select: safeUserSelect }));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: Request) {
  try {
    const session = await requireSession();
    const { currentPassword, ...data } = parseOrThrow(updateProfileSchema, await req.json().catch(() => null));
    const user = await prisma.user.findUniqueOrThrow({ where: { id: session.user.id } });

    const emailChanged = data.email !== normalizeEmail(user.email);
    if (emailChanged) {
      if (!currentPassword) throw fieldError("currentPassword", "Enter your password to change your email");
      if (!(await bcrypt.compare(currentPassword, user.password))) throw fieldError("currentPassword", "That password is incorrect");
      if (await prisma.user.count({ where: { id: { not: user.id }, email: { equals: data.email, mode: "insensitive" } } })) {
        throw fieldError("email", "That email is already in use");
      }
    }
    if (data.username !== user.username && (await prisma.user.count({ where: { id: { not: user.id }, username: data.username } }))) {
      throw fieldError("username", "That username is already in use");
    }

    const [updated] = await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: {
          name: data.name,
          username: data.username,
          email: emailChanged ? data.email : undefined,
          gender: data.gender,
          dateOfBirth: data.dateOfBirth ?? null,
          anniversaryDate: data.anniversaryDate ?? null,
        },
        select: safeUserSelect,
      }),
      // Reset links already sent to the old address stop working.
      ...(emailChanged ? [prisma.passwordResetToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } })] : []),
    ]);
    return NextResponse.json(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
