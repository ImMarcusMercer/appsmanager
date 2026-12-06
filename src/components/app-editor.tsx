import { saveApp } from "@/app/actions";
import type { AppRecord } from "@/lib/domain";
export function AppEditor({ app }: { app?: AppRecord }) {
  return (
    <form action={saveApp} className="form-stack">
      {app && <input type="hidden" name="id" value={app.id} />}
      <label>
        App name
        <input
          name="name"
          required
          minLength={2}
          maxLength={100}
          defaultValue={app?.name}
        />
      </label>
      <label>
        App description
        <textarea
          name="description"
          required
          minLength={20}
          maxLength={10000}
          rows={7}
          defaultValue={app?.description}
        />
      </label>
      {!app && (
        <label>
          App logo (optional)
          <input
            name="logo"
            type="file"
            accept="image/png,image/jpeg,image/webp"
          />
          <span className="hint">PNG, JPEG, or WebP. Up to 3 MB.</span>
        </label>
      )}
      {!app && (
        <label>
          Preview image (optional)
          <input
            name="image"
            type="file"
            accept="image/png,image/jpeg,image/webp"
          />
          <span className="hint">PNG, JPEG, or WebP. Up to 3 MB.</span>
        </label>
      )}
      <label>
        Short description (optional)
        <input name="summary" maxLength={180} defaultValue={app?.summary} />
      </label>
      <div className="field-grid">
        <label>
          URL slug (optional)
          <input
            name="slug"
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            defaultValue={app?.slug}
          />
        </label>
        <label>
          Category
          <input
            name="category"
            maxLength={60}
            defaultValue={app?.category ?? "Apps"}
          />
        </label>
      </div>
      <div className="field-grid">
        <label>
          Status
          <select name="status" defaultValue={app?.status ?? "Closed Testing"}>
            {[
              "Coming Soon",
              "Closed Testing",
              "Open Testing",
              "Released",
              "Testing Closed",
            ].map((status) => (
              <option key={status}>{status}</option>
            ))}
          </select>
        </label>
        <label>
          Android package (optional)
          <input name="package_name" defaultValue={app?.package_name} />
        </label>
      </div>
      <label className="check">
        <input
          name="published"
          type="checkbox"
          defaultChecked={app?.published ?? true}
        />{" "}
        Published
      </label>
      <label className="check">
        <input
          name="registration_enabled"
          type="checkbox"
          defaultChecked={app?.registration_enabled ?? true}
        />{" "}
        Accept registrations
      </label>
      <button className="button primary">
        {app ? "Save changes" : "Create app"}
      </button>
    </form>
  );
}
