import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { db } from "./supabase";
import { localMode } from "./local-database";
import { sanitizeImage } from "./image-processing";
import { removeLocalImage } from "./storage-files";
export async function uploadImage(
  appId: string,
  file: File,
  alt: string,
  adminId: string,
  kind: "logo" | "preview" = "preview",
) {
  if (file.size > 3 * 1024 * 1024)
    throw new Error("Images must be 3 MB or smaller.");
  const bytes = await sanitizeImage(Buffer.from(await file.arrayBuffer()));
  const storagePath = `${appId}/${randomUUID()}.webp`;
  if (localMode()) {
    await mkdir(path.join(process.cwd(), ".data", "uploads", appId), {
      recursive: true,
    });
    await writeFile(
      path.join(process.cwd(), ".data", "uploads", storagePath),
      bytes,
    );
  } else {
    const { error } = await db()
      .storage.from("app-images")
      .upload(storagePath, bytes, { contentType: "image/webp", upsert: false });
    if (error)
      throw new Error("Image upload failed. Check Storage configuration.");
  }
  const { error } = await db().rpc("admin_add_asset", {
    p_admin: adminId,
    p_app: appId,
    p_storage_path: storagePath,
    p_alt: alt,
    p_kind: kind,
  });
  if (error) {
    await deleteImageFile(storagePath);
    throw new Error("Unable to save image metadata.");
  }
}
export async function deleteImageFile(storagePath: string) {
  if (!/^[a-f0-9-]{36}\/[a-f0-9-]{36}\.(png|jpg|webp)$/.test(storagePath))
    throw new Error("Invalid image path.");
  if (localMode())
    await removeLocalImage(
      path.join(process.cwd(), ".data", "uploads", storagePath),
    );
  else {
    const { error } = await db()
      .storage.from("app-images")
      .remove([storagePath]);
    if (error) throw new Error("Unable to delete image.");
  }
}
