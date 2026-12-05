import "server-only";
import { db } from "./supabase";
import { localMode, localDatabase } from "./local-database";
import { deleteImageFile } from "./images";
export async function maintainPrivacy() {
  const client = db();
  const { error } = await client.rpc("maintain_privacy");
  if (error) throw new Error("Privacy maintenance failed.");
  if (localMode()) {
    await (
      await localDatabase()
    ).query(
      "delete from local_outbox where created_at<now()-interval '7 days' or job_id not in (select id from invitation_jobs)",
    );
  }
  const pending = await client
    .from("storage_deletions")
    .select("*")
    .order("created_at")
    .limit(20);
  if (pending.error) throw new Error("Unable to read storage cleanup queue.");
  for (const image of pending.data) {
    try {
      await deleteImageFile(image.storage_path);
      const removed = await client
        .from("storage_deletions")
        .delete()
        .eq("id", image.id);
      if (removed.error) throw new Error("Storage queue update failed.");
    } catch {
      /* Leave durable entries for retry; the path is inaccessible through media routes. */
    }
  }
}
