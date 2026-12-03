import type { NextAuthOptions, Session } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { compare } from "bcrypt";
import { NextResponse } from "next/server";
import { redirect } from "next/navigation";
import { Prisma, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { findUserByEmail } from "@/lib/users";

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(prisma),
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;

        const user = await findUserByEmail(credentials.email);

        if (!user || !user.password || user.deletedAt) return null;

        const isValid = await compare(credentials.password, user.password);
        if (!isValid) return null;

        return user;
      },
    }),
  ],
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/auth/login",
  },
  callbacks: {
    async session({ session, token }) {
      if (token?.sub) {
        const user = await prisma.user.findUnique({ where: { id: token.sub } });
        // A deactivated or deleted user's JWT stays valid for up to 30 days. Hand back an
        // empty session so useSession() reports "unauthenticated" and getServerSession()
        // returns null — otherwise the login page's GuestOnly would bounce them straight
        // back to /dashboard, which redirects them to login again (loop).
        if (!user || user.deletedAt) return {} as typeof session;
        session.user.id = user.id;
        // Fresh from the database, so a profile edit shows without signing in again.
        session.user.name = user.name;
        session.user.email = user.email;
        session.user.username = user.username;
        session.user.role = user.role;
        session.user.baseId = user.baseId;
        session.user.mustChangePassword = user.mustChangePassword;
      }
      return session;
    },
  },
};

export function getSession() {
  return getServerSession(authOptions);
}

/**
 * Server-component equivalent of `requireSession()`: the session only if its user still
 * exists and is not deactivated, with a fresh `mustChangePassword`. Returns null otherwise
 * (the dashboard layout/pages redirect to /auth/login on null). Use this in server pages
 * instead of `getSession()`, which trusts the JWT alone.
 */
export async function getActiveSession(): Promise<Session | null> {
  const session = await getSession();
  if (!session?.user?.id) return null;
  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { deletedAt: true, mustChangePassword: true } });
  if (!user || user.deletedAt) return null;
  session.user.mustChangePassword = user.mustChangePassword;
  return session;
}

/** Server pages: the active session, or a redirect to /auth/login (deactivated/missing user). */
export async function requirePageSession(): Promise<Session> {
  const session = await getActiveSession();
  if (!session) redirect("/auth/login");
  return session;
}

export class ApiError extends Error {
  status: number;
  fieldErrors?: Record<string, string[]>;

  constructor(status: number, message: string, fieldErrors?: Record<string, string[]>) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

export function handleApiError(error: unknown) {
  if (error instanceof ApiError) {
    // `message` is included alongside `error` for compatibility with existing
    // client code that reads `data.message` from error responses.
    return NextResponse.json(
      { error: error.message, message: error.message, fieldErrors: error.fieldErrors },
      { status: error.status },
    );
  }

  // Record-not-found from update/delete on a missing id (e.g. DELETE /api/x/<bad id>).
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
    return NextResponse.json({ error: "Not found", message: "Not found" }, { status: 404 });
  }

  console.error("[API_ERROR]", error);
  return NextResponse.json({ error: "Internal Server Error", message: "Internal Server Error" }, { status: 500 });
}

// `allowPendingPasswordChange` is only for the change-password route itself: every other
// API refuses accounts that still have to replace an admin-issued/shared password, so the
// "set your own password" screen is a real block, not just a cover over the dashboard.
export async function requireSession({ allowPendingPasswordChange = false } = {}): Promise<Session> {
  const session = await getSession();
  // A token whose user no longer resolves carries no id — reject it before Prisma does (500).
  if (!session?.user?.id) {
    throw new ApiError(401, "Unauthorized");
  }

  // A user deactivated after their JWT was issued must lose access immediately,
  // not just be blocked from signing in again — re-check on every request.
  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { deletedAt: true, mustChangePassword: true } });
  if (!user || user.deletedAt) {
    throw new ApiError(401, "Unauthorized");
  }
  if (user.mustChangePassword && !allowPendingPasswordChange) {
    throw new ApiError(403, "Please set a new password before continuing");
  }

  return session;
}

export async function requireRole(roles: UserRole[]): Promise<Session> {
  const session = await requireSession();
  if (!roles.includes(session.user.role as UserRole)) {
    throw new ApiError(403, "Forbidden");
  }
  return session;
}

/**
 * Non-SUPERADMIN users may only mutate data scoped to their own base.
 * A null/undefined baseId (cross-base data) is SUPERADMIN-only.
 */
export function assertBaseAccess(session: Session, baseId: string | null | undefined) {
  if (session.user.role === "SUPERADMIN") return;

  if (!baseId || baseId !== session.user.baseId) {
    throw new ApiError(403, "You do not have access to this base");
  }
}
