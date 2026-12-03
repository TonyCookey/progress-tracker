// src/app/api/birthdays/route.ts
import { NextResponse } from "next/server";
import { getUpcomingBirthdays } from "@/lib/getUpcomingBirthdays";
import { requireSession, handleApiError } from "@/lib/auth";
import { readScope } from "@/lib/access";

// Reads the session (headers), so it must never be prerendered at build time.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await requireSession();
    const birthdays = await getUpcomingBirthdays(await readScope(session));
    return NextResponse.json(birthdays);
  } catch (error) {
    return handleApiError(error);
  }
}
