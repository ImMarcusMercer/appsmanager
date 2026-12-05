import Link from "next/link";
import { requireAdminPage } from "@/lib/supabase";
import { AppEditor } from "@/components/app-editor";
export default async function NewApp({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  await requireAdminPage();
  const { notice } = await searchParams;
  return (
    <section className="page-wrap editor-wrap">
      <Link className="text-link" href="/admin">
        ← App Management
      </Link>
      <h1>Add app</h1>
      {notice && (
        <p role="status" className="notice">
          {notice}
        </p>
      )}
      <div className="admin-panel">
        <AppEditor />
      </div>
    </section>
  );
}
