import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdminPage } from "@/lib/supabase";
import { localDatabase, localMode } from "@/lib/local-database";
export const metadata = {
  referrer: "no-referrer" as const,
  robots: { index: false, follow: false },
};
export default async function Outbox() {
  await requireAdminPage();
  if (!localMode()) notFound();
  const { rows } = await (
    await localDatabase()
  ).query<{
    id: string;
    message: { to: string[]; subject: string; text: string };
  }>("select id,message from local_outbox order by created_at desc limit 50");
  return (
    <section className="page-wrap">
      <Link href="/admin" className="text-link">
        ← Admin
      </Link>
      <h1>Local outbox</h1>
      <p>Development messages only. No emails were sent externally.</p>
      {rows.map((row) => (
        <article className="admin-panel" key={row.id}>
          <small>{row.message.to.join(", ")}</small>
          <h2>{row.message.subject}</h2>
          <pre className="mail-body">
            {row.message.text.split(/(https?:\/\/[^\s]+)/).map((part, i) =>
              /^https?:\/\//.test(part) ? (
                <a key={i} href={part}>
                  {part}
                </a>
              ) : (
                part
              ),
            )}
          </pre>
        </article>
      ))}
      {!rows.length && (
        <p>No messages yet. Process the email queue from the dashboard.</p>
      )}
    </section>
  );
}
