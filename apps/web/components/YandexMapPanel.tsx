"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Compass, ExternalLink, MapPin, Navigation } from "lucide-react";
import type { PublicCatalogData } from "../lib/api.ts";
import { optionalAuthFetch } from "../lib/firebase.ts";
import {
  buildYandexMapsRouteUrl,
  buildYandexNavigatorUrl,
} from "../lib/sochi-time.ts";

type CatalogVenue = PublicCatalogData["venues"][number];

type YMaps3Global = {
  ready: Promise<void>;
  YMap: new (
    container: HTMLElement,
    props: { location: { center: [number, number]; zoom: number } },
  ) => {
    addChild: (child: unknown) => void;
    destroy?: () => void;
  };
  YMapDefaultSchemeLayer: new () => unknown;
  YMapDefaultFeaturesLayer: new () => unknown;
  YMapMarker: new (
    props: { coordinates: [number, number] },
    element: HTMLElement,
  ) => unknown;
};

export function YandexMapPanel({
  venues,
  userCoords,
  onLocate,
  locating,
}: {
  venues: CatalogVenue[];
  userCoords: { lat: number; lng: number } | null;
  onLocate: () => void;
  locating: boolean;
}) {
  const [selectedId, setSelectedId] = useState<number | null>(
    venues[0]?.id ?? null,
  );
  const selectedVenue =
    venues.find((v) => v.id === selectedId) ?? venues[0] ?? null;
  const mapHostRef = useRef<HTMLDivElement | null>(null);
  const apiKey = process.env.NEXT_PUBLIC_YANDEX_MAPS_API_KEY || "";
  const [ymapsLoaded, setYmapsLoaded] = useState(false);

  useEffect(() => {
    if (!selectedVenue && venues[0]) {
      setSelectedId(venues[0].id);
    }
  }, [venues, selectedVenue]);

  useEffect(() => {
    if (!apiKey || !mapHostRef.current || !selectedVenue) return;
    let disposed = false;
    let mapInstance: { destroy?: () => void } | null = null;

    const mountMap = async () => {
      const win = window as unknown as { ymaps3?: YMaps3Global };
      if (!win.ymaps3) {
        await new Promise<void>((resolve, reject) => {
          const existing = document.querySelector<HTMLScriptElement>(
            'script[data-ymaps3="true"]',
          );
          if (existing) {
            existing.addEventListener("load", () => resolve(), { once: true });
            existing.addEventListener("error", () => reject(), { once: true });
            return;
          }
          const script = document.createElement("script");
          script.src = `https://api-maps.yandex.ru/v3/?apikey=${encodeURIComponent(apiKey)}&lang=ru_RU`;
          script.async = true;
          script.dataset.ymaps3 = "true";
          script.onload = () => resolve();
          script.onerror = () => reject();
          document.head.appendChild(script);
        });
      }

      const ymaps3 = (window as unknown as { ymaps3?: YMaps3Global }).ymaps3;
      if (!ymaps3 || disposed || !mapHostRef.current) return;
      await ymaps3.ready;
      if (disposed || !mapHostRef.current) return;

      mapHostRef.current.innerHTML = "";
      const map = new ymaps3.YMap(mapHostRef.current, {
        location: {
          center: [selectedVenue.longitude, selectedVenue.latitude],
          zoom: 13,
        },
      });
      map.addChild(new ymaps3.YMapDefaultSchemeLayer());
      map.addChild(new ymaps3.YMapDefaultFeaturesLayer());

      for (const v of venues) {
        const pin = document.createElement("button");
        pin.type = "button";
        pin.textContent = v.name;
        pin.style.cssText =
          v.id === selectedVenue.id
            ? "padding:6px 10px;border-radius:10px;background:#FF2E7E;color:#fff;font-size:12px;font-weight:700;border:1px solid #fff;cursor:pointer;white-space:nowrap;"
            : "padding:5px 9px;border-radius:10px;background:#0E121D;color:#F8FAFC;font-size:11.5px;font-weight:600;border:1px solid rgba(255,255,255,0.25);cursor:pointer;white-space:nowrap;";
        pin.onclick = () => setSelectedId(v.id);
        map.addChild(
          new ymaps3.YMapMarker(
            { coordinates: [v.longitude, v.latitude] },
            pin,
          ),
        );
      }
      mapInstance = map;
      setYmapsLoaded(true);
    };

    void mountMap().catch(() => {
      setYmapsLoaded(false);
    });

    return () => {
      disposed = true;
      mapInstance?.destroy?.();
    };
  }, [apiKey, venues, selectedVenue]);

  function trackRoute(venueId: number) {
    void optionalAuthFetch("/api/analytics/track", {
      method: "POST",
      body: JSON.stringify({ eventType: "route_click", venueId }),
    }).catch(() => {});
  }

  function openNavigatorRoute(
    e: React.MouseEvent<HTMLAnchorElement>,
    venue: CatalogVenue,
  ) {
    trackRoute(venue.id);
    const webUrl = buildYandexMapsRouteUrl(
      userCoords?.lat ?? null,
      userCoords?.lng ?? null,
      venue.latitude,
      venue.longitude,
    );
    const naviUrl = buildYandexNavigatorUrl(
      userCoords?.lat ?? null,
      userCoords?.lng ?? null,
      venue.latitude,
      venue.longitude,
    );
    const isMobileUa = /Android|iPhone|iPad|iPod/i.test(
      typeof navigator !== "undefined" ? navigator.userAgent : "",
    );
    e.preventDefault();
    if (!isMobileUa) {
      window.open(webUrl, "_blank", "noopener,noreferrer");
      return;
    }
    window.location.href = naviUrl;
    window.setTimeout(() => {
      if (document.visibilityState === "visible") {
        window.open(webUrl, "_blank", "noopener,noreferrer");
      }
    }, 900);
  }

  const centerLat = selectedVenue?.latitude ?? 43.585472;
  const centerLng = selectedVenue?.longitude ?? 39.723098;
  const widgetPoints = venues
    .slice(0, 12)
    .map(
      (v) =>
        `${v.longitude},${v.latitude},${v.id === selectedVenue?.id ? "pm2rdm" : "pm2blm"}`,
    )
    .join("~");
  const widgetUrl = `https://yandex.ru/map-widget/v1/?ll=${centerLng}%2C${centerLat}&z=13${
    widgetPoints ? `&pt=${encodeURIComponent(widgetPoints)}` : ""
  }`;

  return (
    <section id="map" className="section stack">
      <div className="row spread">
        <div>
          <h2>Интерактивная карта Сочи</h2>
          <p className="muted">
            Выберите заведение на карте или в списке и проложите маршрут в
            Яндекс Навигаторе.
          </p>
        </div>
        <button
          type="button"
          className="button secondary button-compact"
          onClick={onLocate}
          disabled={locating}
        >
          <Compass size={16} />
          <span>{locating ? "Определяем…" : "Моё местоположение"}</span>
        </button>
      </div>

      {!venues.length ? (
        <div className="card">
          <h3>Нет заведений под выбранные фильтры</h3>
          <p className="muted">
            Переключите режим на «Сегодня вечером» или расширьте радиус поиска.
          </p>
        </div>
      ) : (
        <div className="map-shell">
          <div className="stack">
            <div className="map-frame">
              {apiKey ? (
                <div
                  ref={mapHostRef}
                  style={{ width: "100%", height: 420 }}
                />
              ) : null}
              {(!apiKey || !ymapsLoaded) && (
                <iframe
                  title="Карта заведений Сочи — Яндекс Карты"
                  src={widgetUrl}
                  style={{
                    position: apiKey ? "absolute" : "relative",
                    inset: apiKey ? 0 : undefined,
                    width: "100%",
                    height: 420,
                    border: 0,
                    display: "block",
                  }}
                  loading="lazy"
                  allowFullScreen
                />
              )}
            </div>

            {selectedVenue && (
              <div className="card stack">
                <div className="row spread">
                  <div>
                    <h3>{selectedVenue.name}</h3>
                    <div className="meta-line">
                      <span>{selectedVenue.kind}</span>
                      <span>·</span>
                      <span>{selectedVenue.district}</span>
                      <span>·</span>
                      <span>{selectedVenue.address}</span>
                    </div>
                  </div>
                  <span
                    className={
                      selectedVenue.openNow
                        ? "status-text status-open"
                        : "status-text status-warn"
                    }
                  >
                    {selectedVenue.openNow ? "Открыто сейчас" : "Откроется позже"}
                  </span>
                </div>

                <div className="meta-line tabular">
                  <span>{selectedVenue.distanceKm} км</span>
                  <span>·</span>
                  <span>~{selectedVenue.etaAutoMin} мин на авто</span>
                  <span>·</span>
                  <span>~{selectedVenue.etaWalkMin} мин пешком</span>
                </div>

                <div className="row">
                  <a
                    className="button"
                    href={buildYandexMapsRouteUrl(
                      userCoords?.lat ?? null,
                      userCoords?.lng ?? null,
                      selectedVenue.latitude,
                      selectedVenue.longitude,
                    )}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => openNavigatorRoute(e, selectedVenue)}
                  >
                    <Navigation size={16} />
                    <span>В путь (Навигатор)</span>
                  </a>
                  <a
                    className="button secondary"
                    href={buildYandexMapsRouteUrl(
                      userCoords?.lat ?? null,
                      userCoords?.lng ?? null,
                      selectedVenue.latitude,
                      selectedVenue.longitude,
                    )}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => trackRoute(selectedVenue.id)}
                  >
                    <ExternalLink size={16} />
                    <span>Яндекс Карты</span>
                  </a>
                  <Link
                    className="button secondary"
                    href={`/venues/${selectedVenue.slug}`}
                  >
                    <span>Открыть заведение</span>
                  </Link>
                </div>
              </div>
            )}
          </div>

          <div className="map-venue-list" role="listbox" aria-label="Заведения на карте">
            {venues.map((v) => (
              <button
                key={v.id}
                type="button"
                role="option"
                aria-selected={v.id === selectedVenue?.id}
                className="map-venue-item"
                onClick={() => setSelectedId(v.id)}
              >
                <div className="row spread" style={{ width: "100%" }}>
                  <strong>{v.name}</strong>
                  <span className="mono muted">{v.distanceKm} км</span>
                </div>
                <div className="meta-line">
                  <MapPin size={13} />
                  <span>{v.district}</span>
                  <span>·</span>
                  <span
                    className={
                      v.openNow
                        ? "status-text status-open"
                        : "status-text status-warn"
                    }
                  >
                    {v.openNow ? "Открыто" : "Закрыто сейчас"}
                  </span>
                  {v.activeEventsCount > 0 && (
                    <>
                      <span>·</span>
                      <span className="meta-accent">
                        Событий: {v.activeEventsCount}
                      </span>
                    </>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
