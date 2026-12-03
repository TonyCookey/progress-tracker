import { NextResponse } from "next/server";
import { getUsers } from "@/lib/users";
import { requireSession, handleApiError } from "@/lib/auth";
import { readScope } from "@/lib/access";

// Reads the session (headers), so it must never be prerendered at build time.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await requireSession();
    const users = await getUsers(await readScope(session));
    return NextResponse.json(users);
  } catch (error) {
    return handleApiError(error);
  }
}
