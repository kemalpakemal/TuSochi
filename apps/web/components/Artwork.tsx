"use client";

import { useState } from "react";

const FALLBACK_IMAGES = [
  "/images/venue-dj.jpg",
  "/images/venue-lounge.jpg",
  "/images/venue-stage.jpg",
  "/images/venue-seafront.jpg",
];

export function Artwork({
  index = 0,
  photo,
  alt = "",
  className = "media-frame",
  scrim = true,
}: {
  index?: number;
  photo?: string | null;
  alt?: string;
  className?: string;
  scrim?: boolean;
}) {
  const defaultSrc =
    photo && photo.trim().length > 0
      ? photo
      : FALLBACK_IMAGES[Math.abs(index) % FALLBACK_IMAGES.length];
  const [failed, setFailed] = useState(false);

  return (
    <div className={className}>
      {!failed ? (
        <img
          src={defaultSrc}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <div
          aria-hidden="true"
          style={{
            width: "100%",
            height: "100%",
            background:
              "radial-gradient(circle at 30% 25%, rgba(255,46,126,0.28), rgba(14,18,29,0.96))",
          }}
        />
      )}
      {scrim && <div className="media-scrim" />}
    </div>
  );
}
