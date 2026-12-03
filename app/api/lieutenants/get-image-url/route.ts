import { NextRequest, NextResponse } from "next/server";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { z } from "zod";
import { r2 } from "@/lib/r2";
import { prisma } from "@/lib/prisma";
import { requireSession, handleApiError, ApiError } from "@/lib/auth";
import { readScope, assertTeenRead } from "@/lib/access";
import { parseOrThrow } from "@/lib/validation/parse";

// Signs a person's photo only — never a caller-supplied key (S19). The client names the
// record; the key comes from the DB. Report files have their own download route
// (reports/monthly/[id]/download) and can never be signed through here.
const getImageUrlSchema = z
  .object({
    subject: z.enum(["teen", "general"]),
    id: z.string().min(1, "id is required"),
  })
  .strict();

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();
    const { subject, id } = parseOrThrow(getImageUrlSchema, await req.json().catch(() => null));

    let imageKey: string | null = null;
    if (subject === "teen") {
      const teen = await prisma.teen.findUnique({ where: { id }, select: { id: true, baseId: true, imageKey: true } });
      if (!teen) throw new ApiError(404, "Not found");
      await assertTeenRead(await readScope(session), teen);
      imageKey = teen.imageKey;
    } else {
      // A general's photo is visible to any signed-in user (unchanged).
      const user = await prisma.user.findUnique({ where: { id }, select: { imageKey: true } });
      if (!user) throw new ApiError(404, "Not found");
      imageKey = user.imageKey;
    }

    if (!imageKey) throw new ApiError(404, "No image");

    const url = await getSignedUrl(r2, new GetObjectCommand({ Bucket: process.env.R2_BUCKET!, Key: imageKey }), { expiresIn: 3600 });

    return NextResponse.json({ url });
  } catch (error) {
    return handleApiError(error);
  }
}
