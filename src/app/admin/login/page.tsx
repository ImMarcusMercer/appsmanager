import { redirect } from "next/navigation";
import { requireAdminPage } from "@/lib/supabase";
export default async function AdminLogin() {
  await requireAdminPage();
  redirect("/admin");
}
