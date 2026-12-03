import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole, handleApiError } from "@/lib/auth";
import { parseOrThrow } from "@/lib/validation/parse";
import { accessSettingsSchema } from "@/lib/validation/appSettings";
import { APP_SETTINGS_KEY, getAppSettings } from "@/lib/access";

// Reads the session (headers), so it must never be prerendered at build time.
export const dynamic = "force-dynamic";

// Settings → Access: the single cross-base READ switch (lib/access.ts). Writes are never
// affected by it — they stay on assertBaseAccess.
export async function GET() {
  try {
    await requireRole(["SUPERADMIN"]);
    return NextResponse.json(await getAppSettings());
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: Request) {
  try {
    await requireRole(["SUPERADMIN"]);
    const { crossBaseReads } = parseOrThrow(accessSettingsSchema, await req.json().catch(() => null));

    const settings = await prisma.appSettings.upsert({
      where: { key: APP_SETTINGS_KEY },
      update: { crossBaseReads },
      create: { key: APP_SETTINGS_KEY, crossBaseReads },
    });

    return NextResponse.json({ crossBaseReads: settings.crossBaseReads });
  } catch (error) {
    return handleApiError(error);
  }
}
