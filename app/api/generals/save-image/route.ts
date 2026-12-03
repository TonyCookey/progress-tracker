import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { r2 } from "@/lib/r2";
import { requireSession, handleApiError, ApiError } from "@/lib/auth";
import { parseOrThrow } from "@/lib/validation/parse";

const saveImageSchema = z.object({
  userId: z.string().min(1, "userId is required"),
  key: z.string().min(1, "key is required").max(512),
});

// Only keys minted by upload-url for THIS general are accepted (S19).
function isGeneralImageKey(key: string, userId: string) {
  const prefix = `general/${userId}/`;
  return key.startsWith(prefix) && !key.includes("..") && /^[A-Za-z0-9_-]+\.jpg$/.test(key.slice(prefix.length));
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();
    const { userId, key } = parseOrThrow(saveImageSchema, await req.json().catch(() => null));

    if (!isGeneralImageKey(key, userId)) {
      throw new ApiError(400, "Invalid image key", { key: ["Key does not belong to this general"] });
    }

    const user = await prisma.user.findFirst({ where: { id: userId, deletedAt: null }, select: { id: true, imageKey: true } });
    if (!user) {
      return NextResponse.json({ error: "General not found" }, { status: 404 });
    }

    if (session.user.role !== "SUPERADMIN" && session.user.id !== userId) {
      throw new ApiError(403, "Forbidden");
    }

    await prisma.user.update({
      where: { id: userId },
      data: { imageKey: key },
    });

    // delete old image if exists (only ever one of this general's own keys)
    if (user.imageKey && user.imageKey !== key && user.imageKey.startsWith(`general/${user.id}/`)) {
      // Best effort: a failed cleanup must not fail the new photo.
      await r2.send(
        new DeleteObjectCommand({
          Bucket: process.env.R2_BUCKET!,
          Key: user.imageKey,
        }),
      ).catch((error) => console.error("[save-image] Failed to delete old photo", error));
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
