import type { AppRecord } from "./domain";

export const appLogo = (app: AppRecord) =>
  app.images?.find((image) => image.kind === "logo");
export const appPreviews = (app: AppRecord) =>
  app.images?.filter((image) => image.kind === "preview") ?? [];
export const appCover = (app: AppRecord) => appPreviews(app)[0] ?? appLogo(app);
