import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { db, requireAdminPage } from "@/lib/supabase";
import { AppEditor } from "@/components/app-editor";
import { TemplateEditor } from "@/components/template-editor";
import { defaultTemplates } from "@/lib/email-templates";
import { addImage, removeImage, saveTestingUrl } from "@/app/actions";
import type { AppRecord } from "@/lib/domain";
import { ConfirmAction } from "@/components/confirm-action";
export default async function EditApp({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  await requireAdminPage();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { notice } = await searchParams;
  const [app, images, templates, testing] = await Promise.all([
    db().from("apps").select("*").eq("id", id).single(),
    db().from("app_assets").select("*").eq("app_id", id).order("created_at"),
    db().from("email_templates").select("*").eq("app_id", id),
    db().from("app_testing_config").select("*").eq("app_id", id).maybeSingle(),
  ]);
  if (app.error || images.error || templates.error || testing.error)
    throw new Error("Unable to load app settings.");
  if (!app.data) notFound();
  return (
    <section className="page-wrap editor-wrap">
      <Link className="text-link" href="/admin">
        ← App Management
      </Link>
      <div className="admin-heading">
        <h1>{app.data.name}</h1>
        <Link
          className="button primary"
          href={`/admin/apps/${id}/registrations`}
        >
          Registrations →
        </Link>
      </div>
      {notice && (
        <p role="status" className="notice">
          {notice}
        </p>
      )}
      <section className="admin-panel">
        <h2>App details</h2>
        <AppEditor app={app.data as AppRecord} />
      </section>
      <section className="admin-panel">
        <h2>Images</h2>
        <p className="hint">
          The first image appears as the app icon. Additional images form the
          cover and preview gallery. Original proportions are preserved.
        </p>
        <div className="image-grid">
          {images.data.map((image) => (
            <div key={image.id}>
              <img
                src={`/media/${image.id}`}
                alt={image.alt_text || app.data.name}
              />
              <ConfirmAction
                action={removeImage}
                fields={{ id: image.id }}
                label="Remove image"
                message="This removes the image from the app’s public presentation and queues its file for deletion."
              />
            </div>
          ))}
        </div>
        {!images.data.length && <p>No images yet.</p>}
        <form action={addImage} className="form-stack">
          <input type="hidden" name="app_id" value={id} />
          <label>
            Image
            <input
              name="image"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              required
            />
          </label>
          <label>
            Image description
            <input name="alt_text" maxLength={200} />
          </label>
          <p className="hint">PNG, JPEG, or WebP. Up to 3 MB per image.</p>
          <button className="button primary">Upload image</button>
        </form>
      </section>
      <section className="admin-panel" id="email-templates">
        <h2>Email templates</h2>
        {(["verification", "invitation"] as const).map((kind) => (
          <TemplateEditor
            key={kind}
            appId={id}
            appName={app.data.name}
            kind={kind}
            initial={
              templates.data.find((t) => t.kind === kind) ??
              defaultTemplates[kind]
            }
          />
        ))}
      </section>
      <section className="admin-panel">
        <h2>Google Play access</h2>
        <form action={saveTestingUrl} className="form-stack">
          <input type="hidden" name="id" value={id} />
          <label>
            Testing URL
            <input
              name="testing_url"
              type="url"
              required
              placeholder="https://play.google.com/apps/testing/com.example.app"
              defaultValue={testing.data?.testing_url}
            />
          </label>
          <button className="button primary">Save testing URL</button>
        </form>
      </section>
    </section>
  );
}
