import { MapPin, UtensilsCrossed, Swords, Shapes } from "lucide-react";
import type { AppRecord } from "@/lib/domain";
import { MediaImage } from "./media-image";
import { appLogo, appCover } from "@/lib/app-media";
export function appTheme(app: Pick<AppRecord, "slug" | "name">) {
  const name = `${app.slug} ${app.name}`.toLowerCase();
  return name.includes("foodfind")
    ? "food"
    : name.includes("mortal")
      ? "blade"
      : name.includes("bhfind")
        ? "home"
        : "studio";
}
export function AppSymbol({ theme }: { theme: string }) {
  const Icon =
    theme === "home"
      ? MapPin
      : theme === "food"
        ? UtensilsCrossed
        : theme === "blade"
          ? Swords
          : Shapes;
  return <Icon aria-hidden="true" strokeWidth={1.6} />;
}
export function AppIcon({
  app,
  className = "",
}: {
  app: AppRecord;
  className?: string;
}) {
  const image = appLogo(app);
  return (
    <span className={`app-icon theme-${appTheme(app)} ${className}`}>
      {image ? (
        <MediaImage
          src={`/media/${image.id}`}
          alt=""
          fallback={<AppSymbol theme={appTheme(app)} />}
        />
      ) : (
        <AppSymbol theme={appTheme(app)} />
      )}
    </span>
  );
}
export function AppArtwork({ app }: { app: AppRecord }) {
  const theme = appTheme(app),
    cover = appCover(app);
  if (cover)
    return (
      <div className={`product-art theme-${theme} uploaded-art`}>
        <MediaImage
          src={`/media/${cover.id}`}
          alt={cover.alt_text || `${app.name} preview`}
          fallback={<AppSymbol theme={theme} />}
        />
      </div>
    );
  return (
    <div className={`product-art theme-${theme}`} aria-hidden="true">
      <div className="art-texture" />
      {theme === "home" ? (
        <div className="map-scene">
          <div className="map-road road-one" />
          <div className="map-road road-two" />
          <div className="map-road road-three" />
          <div className="map-building b-one" />
          <div className="map-building b-two" />
          <div className="map-building b-three" />
          <span className="map-target">
            <MapPin size={30} />
          </span>
          <span className="map-dot md-one" />
          <span className="map-dot md-two" />
        </div>
      ) : theme === "food" ? (
        <div className="food-scene">
          <span className="food-orbit" />
          <div className="food-plate">
            <div className="food-center">
              <UtensilsCrossed size={46} strokeWidth={1.3} />
            </div>
          </div>
          <span className="food-leaf leaf-one" />
          <span className="food-leaf leaf-two" />
          <span className="food-seasoning" />
        </div>
      ) : theme === "blade" ? (
        <div className="blade-scene">
          <span className="blade-eclipse" />
          <span className="blade-shape blade-one" />
          <span className="blade-shape blade-two" />
          <span className="blade-ground" />
          <span className="blade-crosshair" />
        </div>
      ) : (
        <div className="studio-scene">
          <Shapes size={70} strokeWidth={1} />
          <span />
          <i />
        </div>
      )}
    </div>
  );
}
