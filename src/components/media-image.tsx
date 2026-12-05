"use client";
import { useEffect, useRef, useState } from "react";
export function MediaImage({
  src,
  alt,
  fallback,
}: {
  src: string;
  alt: string;
  fallback?: React.ReactNode;
}) {
  const image = useRef<HTMLImageElement>(null),
    [loading, setLoading] = useState(true),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    if (image.current?.complete) {
      setLoading(false);
      setFailed(!image.current.naturalWidth);
    }
  }, [src]);
  if (failed) return <>{fallback}</>;
  return (
    <>
      <img
        ref={image}
        src={src}
        alt={alt}
        loading="lazy"
        className={loading ? "asset-image asset-loading" : "asset-image"}
        onLoad={() => setLoading(false)}
        onError={() => {
          setFailed(true);
          setLoading(false);
        }}
      />
      {loading && (
        <span className="media-skeleton skeleton" aria-hidden="true" />
      )}
    </>
  );
}
