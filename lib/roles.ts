// Pure role helpers (safe in client components). Server rules live in lib/auth.ts/access.ts.
//   SUPERADMIN = everything, all bases.
//   BASE_ADMIN = runs one base: lieutenants, households, activities, offerings, reports…
//   the rest   = leaders, limited to the platoons/squads they lead or support.
export const ROLES = ["SUPERADMIN", "BASE_ADMIN", "GENERAL", "COLONEL", "VOLUNTEER"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  SUPERADMIN: "Super Admin",
  BASE_ADMIN: "Base Admin",
  GENERAL: "General",
  COLONEL: "Colonel",
  VOLUNTEER: "Volunteer",
};

export const roleLabel = (role?: string | null) => ROLE_LABEL[role as Role] ?? role ?? "-";

/** Roles that manage a whole base. Typed mutable so it can be passed to requireRole. */
export const MANAGER_ROLES: Role[] = ["SUPERADMIN", "BASE_ADMIN"];

export const isManager = (role?: string | null) => MANAGER_ROLES.includes(role as Role);
