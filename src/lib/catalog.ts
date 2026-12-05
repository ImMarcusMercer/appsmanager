import { configured, db } from "./supabase";
import type { AppRecord } from "./domain";
export async function apps(): Promise<AppRecord[]> {
  if (!configured()) return [];
  const { data, error } = await db()
    .from("apps")
    .select("*")
    .eq("published", true)
    .order("created_at");
  if (error) throw new Error("The app catalog is temporarily unavailable.");
  const { data: assets, error: assetError } = await db()
    .from("app_assets")
    .select("*")
    .order("display_order");
  if (assetError) throw new Error("Unable to load app images.");
  return data.map((app) => ({
    ...app,
    images: assets.filter((asset) => asset.app_id === app.id),
  }));
}
