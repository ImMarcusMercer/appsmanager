import { addImage, removeImage } from "@/app/actions";
import type { AppAsset } from "@/lib/domain";
import { ConfirmAction } from "./confirm-action";

export function AppMediaEditor({
  appId,
  appName,
  assets,
}: {
  appId: string;
  appName: string;
  assets: AppAsset[];
}) {
  return (
    <>
      {(["logo", "preview"] as const).map((kind) => {
        const logo = kind === "logo";
        const images = assets.filter((image) => image.kind === kind);
        return (
          <section className="admin-panel" key={kind}>
            <h2>{logo ? "App logo" : "Preview images"}</h2>
            <p className="hint">
              {logo
                ? "Used as the app icon and as the cover when no preview images are uploaded."
                : "The first preview is the cover. All previews appear in the app gallery."}
            </p>
            <div className="image-grid">
              {images.map((image) => (
                <div key={image.id}>
                  <img
                    src={`/media/${image.id}`}
                    alt={image.alt_text || appName}
                  />
                  <ConfirmAction
                    action={removeImage}
                    fields={{ id: image.id }}
                    label={logo ? "Remove logo" : "Remove preview"}
                    message={
                      logo
                        ? "Remove this app logo?"
                        : "Remove this preview image?"
                    }
                  />
                </div>
              ))}
            </div>
            {!images.length && (
              <p>
                {logo
                  ? "No logo uploaded."
                  : "No previews uploaded. The app logo will be used instead."}
              </p>
            )}
            <form action={addImage} className="form-stack">
              <input type="hidden" name="app_id" value={appId} />
              <input type="hidden" name="kind" value={kind} />
              <label>
                {logo ? "Logo" : "Preview image"}
                <input
                  name="image"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  required
                />
              </label>
              <label>
                {logo ? "Logo description" : "Image description"}
                <input name="alt_text" maxLength={200} />
              </label>
              <p className="hint">PNG, JPEG, or WebP. Up to 3 MB per image.</p>
              <button className="button primary">
                {logo
                  ? images.length
                    ? "Replace logo"
                    : "Upload logo"
                  : "Upload preview"}
              </button>
            </form>
          </section>
        );
      })}
    </>
  );
}
