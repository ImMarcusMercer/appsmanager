import { z } from "zod";
import { db, identity, configured } from "@/lib/supabase";
import { localMode } from "@/lib/local-database";
import { readFile } from "node:fs/promises";
import path from "node:path";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!configured() || !z.uuid().safeParse(id).success)
    return new Response(null, { status: 404 });
  const { data: image } = await db()
    .from("app_assets")
    .select("*")
    .eq("id", id)
    .single();
  if (!image) return new Response(null, { status: 404 });
  const { data: app } = await db()
    .from("apps")
    .select("published")
    .eq("id", image.app_id)
    .single();
  if (!app || (!app.published && !(await identity())?.adminReady))
    return new Response(null, { status: 404 });
  if (
    !/^[a-f0-9-]{36}\/[a-f0-9-]{36}\.(png|jpg|webp)$/.test(image.storage_path)
  )
    return new Response(null, { status: 404 });
  try {
    let bytes: Uint8Array;
    if (localMode())
      bytes = await readFile(
        path.join(process.cwd(), ".data", "uploads", image.storage_path),
      );
    else {
      const { data, error } = await db()
        .storage.from("app-images")
        .download(image.storage_path);
      if (error || !data) return new Response(null, { status: 404 });
      bytes = new Uint8Array(await data.arrayBuffer());
    }
    const ext = image.storage_path.split(".").pop();
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": ext === "jpg" ? "image/jpeg" : `image/${ext}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
