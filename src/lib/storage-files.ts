import { unlink } from "node:fs/promises";

export async function removeLocalImage(file: string, remove = unlink) {
  try {
    await remove(file);
  } catch (error) {
    // Missing is already deleted. Other failures must retain the retry queue.
    if ((error as NodeJS.ErrnoException)?.code !== "ENOENT") throw error;
  }
}
