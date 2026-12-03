type DateLike = string | Date | null | undefined;

/** A usable date of birth, or null for a missing/invalid one (null must never become 1970). */
function parseDob(dob: DateLike): Date | null {
  if (dob === null || dob === undefined || dob === "") return null;
  const d = new Date(dob);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Age in whole years. Callers must pass a real date - use `ageOf`/`formatAge` when it may be missing. */
export function calculateAge(dob: string | Date): number {
  const birthDate = new Date(dob);
  const today = new Date();

  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();

  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }

  return age;
}

/** Age in years, or null when the date of birth is not set. */
export function ageOf(dob: DateLike): number | null {
  const d = parseDob(dob);
  return d ? calculateAge(d) : null;
}

/** "14 yrs", or null when the date of birth is not set (render "Not set" / hide the tile). */
export function formatAge(dob: DateLike): string | null {
  const age = ageOf(dob);
  return age === null ? null : `${age} yr${age === 1 ? "" : "s"}`;
}

export const hasDob = (dob: DateLike) => parseDob(dob) !== null;
