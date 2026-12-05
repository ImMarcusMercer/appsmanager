import { requireAdminPage } from "@/lib/supabase";
import { AdminSidebar } from "@/components/admin-sidebar";
export const metadata = { robots: { index: false, follow: false } };
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireAdminPage();
  return (
    <div className="admin-workspace container">
      <AdminSidebar />
      <div className="workspace-content">{children}</div>
    </div>
  );
}
