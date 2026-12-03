import { compressImage } from "@/lib/compressImage";

function isHeic(file: File): boolean {
  const type = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  return type === "image/heic" || type === "image/heif" || name.endsWith(".heic") || name.endsWith(".heif");
}

async function toJpegFile(file: File): Promise<File> {
  if (!isHeic(file)) return file;

  const heic2any = (await import("heic2any")).default;
  const converted = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.9 });
  const blob = Array.isArray(converted) ? converted[0] : converted;
  const name = file.name.replace(/\.(heic|heif)$/i, ".jpg");

  return new File([blob], name || "image.jpg", { type: "image/jpeg" });
}

export async function prepareImage(file: File): Promise<File> {
  const jpeg = await toJpegFile(file);
  return compressImage(jpeg);
}

type Subject = "teen" | "general";

const ROUTES: Record<Subject, { uploadUrl: string; saveUrl: string; idField: string }> = {
  teen: { uploadUrl: "/api/lieutenants/upload-url", saveUrl: "/api/lieutenants/save-image", idField: "lieutenantId" },
  general: { uploadUrl: "/api/generals/upload-url", saveUrl: "/api/generals/save-image", idField: "userId" },
};

/** A photo upload failure. `message` is safe to show; technical detail is in `detail`. */
export class PhotoUploadError extends Error {
  constructor(message: string, readonly detail?: unknown) {
    super(message);
    this.name = "PhotoUploadError";
  }
}

export function photoErrorMessage(err: unknown): string {
  return err instanceof PhotoUploadError ? err.message : "The photo could not be uploaded.";
}

async function postJson(url: string, body: unknown): Promise<any> {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch (err) {
    throw new PhotoUploadError("Couldn't reach the server. Check your connection and try again.", err);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new PhotoUploadError(
      res.status === 403 ? "You don't have permission to change this photo." : "The server couldn't process the photo.",
      { url, status: res.status, data },
    );
  }
  return data;
}

/**
 * Uploads an already-converted, already-compressed JPEG (from `prepareImage`)
 * to R2 and saves its key. Does not compress/convert — callers must do that first.
 * Throws PhotoUploadError. Callers save the person first, so report a failure here as a
 * photo problem only (never "failed to create", which invites a duplicate).
 */
export async function uploadPersonImage(finalFile: File, subject: Subject, id: string): Promise<void> {
  const { uploadUrl, saveUrl, idField } = ROUTES[subject];
  const { url, key } = await postJson(uploadUrl, { [idField]: id, fileType: finalFile.type });

  let res: Response;
  try {
    res = await fetch(url, { method: "PUT", body: finalFile, headers: { "Content-Type": finalFile.type } });
  } catch (err) {
    // fetch rejects on a lost connection AND when the bucket's CORS rules don't list this
    // site's origin; browsers don't say which.
    throw new PhotoUploadError("Couldn't reach photo storage. If your connection is fine, ask an admin to check this site is allowed in the storage settings.", err);
  }
  if (!res.ok) {
    throw new PhotoUploadError(`Photo storage rejected the upload (${res.status}).`, await res.text().catch(() => null));
  }

  await postJson(saveUrl, { [idField]: id, key });
}
