import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { r2 } from "@/lib/r2";
import { requireRole, assertBaseAccess, handleApiError, ApiError } from "@/lib/auth";
import { MANAGER_ROLES } from "@/lib/roles";
import { parseOrThrow } from "@/lib/validation/parse";

const saveImageSchema = z.object({
  lieutenantId: z.string().min(1, "lieutenantId is required"),
  key: z.string().min(1, "key is required").max(512),
});

// Only keys minted by upload-url for THIS teen are accepted (S19): otherwise a caller could
// point a photo at any R2 object and get it deleted on the next upload.
function isTeenImageKey(key: string, teenId: string) {
  const prefix = `lieutenant/${teenId}/`;
  return key.startsWith(prefix) && !key.includes("..") && /^[A-Za-z0-9_-]+\.jpg$/.test(key.slice(prefix.length));
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireRole(MANAGER_ROLES);
    const { lieutenantId, key } = parseOrThrow(saveImageSchema, await req.json().catch(() => null));

    if (!isTeenImageKey(key, lieutenantId)) {
      throw new ApiError(400, "Invalid image key", { key: ["Key does not belong to this lieutenant"] });
    }

    const teen = await prisma.teen.findUnique({
      where: { id: lieutenantId },
    });

    if (!teen) {
      return NextResponse.json({ error: "Lieutenant not found" }, { status: 404 });
    }

    assertBaseAccess(session, teen.baseId);

    await prisma.teen.update({
      where: { id: lieutenantId },
      data: { imageKey: key },
    });

    // delete old image if exists (only ever one of this teen's own keys)
    if (teen.imageKey && teen.imageKey !== key && teen.imageKey.startsWith(`lieutenant/${teen.id}/`)) {
      // Best effort: a failed cleanup must not fail the new photo.
      await r2.send(
        new DeleteObjectCommand({
          Bucket: process.env.R2_BUCKET!,
          Key: teen.imageKey,
        }),
      ).catch((error) => console.error("[save-image] Failed to delete old photo", error));
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
