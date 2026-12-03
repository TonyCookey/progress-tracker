import type { FieldValues, Path, UseFormSetError } from "react-hook-form";

export type ApiErrorBody = { message: string; fieldErrors: Record<string, string[]> };

/** Reads `{ error | message, fieldErrors? }` from a failed API response (see handleApiError). */
export async function readApiError(res: Response, fallback = "Something went wrong"): Promise<ApiErrorBody> {
  const data = await res.json().catch(() => null);
  const fieldErrors: Record<string, string[]> = data?.fieldErrors ?? {};
  const message = (data?.error as string) || (data?.message as string) || `${fallback} (${res.status})`;
  return { message, fieldErrors };
}

/**
 * Puts the API's zod `fieldErrors` on the matching form fields (inline errors). `fieldMap`
 * maps an API key to the form field name when they differ. Returns the first message, or
 * null when none of the keys matched a field (show the general message instead).
 */
export function applyFieldErrors<T extends FieldValues>(
  setError: UseFormSetError<T>,
  fieldErrors: Record<string, string[]>,
  fields: readonly string[],
  fieldMap: Record<string, string> = {},
): string | null {
  let first: string | null = null;
  for (const [key, messages] of Object.entries(fieldErrors)) {
    const field = fieldMap[key] ?? key;
    if (!fields.includes(field) || !messages?.length) continue;
    setError(field as Path<T>, { type: "server", message: messages[0] });
    first ??= messages[0];
  }
  return first;
}
