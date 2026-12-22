"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Calendar, Heart, MapPin, Search, Sparkles } from "lucide-react";
import type { PublicCatalogData } from "../lib/api.ts";
import { authFetch, optionalAuthFetch } from "../lib/firebase.ts";
import { loadCachedCatalog, saveCachedCatalog } from "../lib/offline-cache.ts";
import {
  formatRuDate,
  formatRuTime,
  SOCHI_DISTRICTS,
} from "../lib/sochi-time.ts";
import { useAppAuth } from "./AuthProvider.tsx";
import { Artwork } from "./Artwork.tsx";
import { YandexMapPanel } from "./YandexMapPanel.tsx";

export function Catalog({ data: initialData }: { data: PublicCatalogData }) {
  const router = useRouter();
  const { user, openSignInModal } = useAppAuth();
  const [data, setData] = useState<PublicCatalogData>(initialData);
  const [usingCache, setUsingCache] = useState(false);
  const [q, setQ] = useState("");
  const [mode, setMode] = useState<"now" | "tonight" | "date" | "all">(
    "tonight",
  );
  const [date, setDate] = useState(initialData.sochiDate);
  const [category, setCategory] = useState("");
  const [district, setDistrict] = useState("");
  const [city, setCity] = useState(initialData.cities[0]?.slug ?? "sochi");
  const [maxDistanceKm, setMaxDistanceKm] = useState("");
  const [userCoords, setUserCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [locating, setLocating] = useState(false);
  const [loading, setLoading] = useState(false);
  const [favIds, setFavIds] = useState<Set<string>>(new Set());
  const [statusNotice, setStatusNotice] = useState("");

  useEffect(() => {
    saveCachedCatalog(initialData);
  }, [initialData]);

  useEffect(() => {
    if (!user) {
      setFavIds(new Set());
      return;
    }
    void optionalAuthFetch("/api/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((cab) => {
        if (!cab?.favorites?.items) return;
        const next = new Set<string>(
          cab.favorites.items.map(
            (i: { entityType: string; entityId: number }) =>
              `${i.entityType}:${i.entityId}`,
          ),
        );
        setFavIds(next);
      })
      .catch(() => {});
  }, [user]);

  const fetchFiltered = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ mode, city });
      if (q.trim()) params.set("q", q.trim());
      if (category) params.set("category", category);
      if (district) params.set("district", district);
      if (mode === "date" && date) params.set("date", date);
      if (maxDistanceKm) params.set("maxDistanceKm", maxDistanceKm);
      if (userCoords) {
        params.set("lat", String(userCoords.lat));
        params.set("lng", String(userCoords.lng));
      }
      const res = await fetch(`/api/catalog?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const next = (await res.json()) as PublicCatalogData;
        setData(next);
        setUsingCache(false);
        saveCachedCatalog(next);
      } else {
        const cached = loadCachedCatalog();
        if (cached) {
          setData(cached.data);
          setUsingCache(true);
        }
      }
    } catch {
      const cached = loadCachedCatalog();
      if (cached) {
        setData(cached.data);
        setUsingCache(true);
      }
    } finally {
      setLoading(false);
    }
  }, [mode, city, q, category, district, date, maxDistanceKm, userCoords]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchFiltered();
    }, 180);
    return () => clearTimeout(timer);
  }, [fetchFiltered]);

  function handleLocate() {
    if (!navigator.geolocation) {
      setStatusNotice("Геолокация недоступна. Выберите район вручную.");
      return;
    }
    setLocating(true);
    setStatusNotice("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setLocating(false);
        setStatusNotice("Расстояние пересчитано от вашей текущей геопозиции.");
      },
      () => {
        setLocating(false);
        setStatusNotice(
          "Доступ к геопозиции не выдан — показаны расстояния от центра района.",
        );
      },
      { enableHighAccuracy: false, timeout: 7000 },
    );
  }

  async function toggleFavorite(
    entityType: "venue" | "event",
    entityId: number,
  ) {
    if (!user) {
      openSignInModal();
      return;
    }
    const key = `${entityType}:${entityId}`;
    const res = await authFetch("/api/favorites/toggle", {
      method: "POST",
      body: JSON.stringify({ entityType, entityId }),
    });
    if (res.ok) {
      const json = (await res.json()) as { favorited: boolean };
      setFavIds((prev) => {
        const next = new Set(prev);
        if (json.favorited) next.add(key);
        else next.delete(key);
        return next;
      });
    }
  }

  const featuredAd = data.ads.find(
    (a) => a.slot === "catalog_top" || a.slot === "hero",
  );

  return (
    <div id="catalog" className="stack">
      {featuredAd && (
        <div className="notice row spread">
          <div className="row">
            <Sparkles size={16} className="accent" />
            <strong>{featuredAd.title}</strong>
          </div>
          <span className="muted">Выбор площадки TuSochi</span>
        </div>
      )}

      {usingCache && (
        <div className="notice">
          Показаны сохранённые на устройстве данные афиши (офлайн-режим).
        </div>
      )}

      <section className="filters-panel" aria-label="Фильтры карты и афиши">
        <div className="row spread">
          <div className="segmented" role="group" aria-label="Режим времени">
            {(
              [
                { id: "now", label: "Сейчас" },
                { id: "tonight", label: "Сегодня вечером" },
                { id: "date", label: "На дату" },
                { id: "all", label: "Все ближайшие" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={mode === item.id}
                onClick={() => setMode(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          {mode === "date" && (
            <label style={{ minWidth: 180 }}>
              Дата афиши (МСК)
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
          )}
        </div>

        <div className="filters-grid">
          <label>
            <span className="row">
              <Search size={14} /> Поиск по событиям, местам или артистам
            </span>
            <input
              placeholder="DJ, бар, Адлер, караоке…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>

          <label>
            Формат
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">Все категории</option>
              {data.categories.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>

          <label>
            Район
            <select
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
            >
              <option value="">Весь Сочи</option>
              {SOCHI_DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>

          <label>
            Радиус / Город
            <div className="row" style={{ flexWrap: "nowrap" }}>
              <select
                aria-label="Максимальное расстояние"
                value={maxDistanceKm}
                onChange={(e) => setMaxDistanceKm(e.target.value)}
              >
                <option value="">Любое расстояние</option>
                <option value="3">До 3 км</option>
                <option value="8">До 8 км</option>
                <option value="20">До 20 км</option>
              </select>
              {data.cities.length > 1 && (
                <select
                  aria-label="Город"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                >
                  {data.cities.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </label>
        </div>

        {statusNotice && <p className="muted">{statusNotice}</p>}
      </section>

      <div className="row spread">
        <h2>
          {mode === "now"
            ? "Идёт прямо сейчас"
            : mode === "tonight"
              ? "Афиша на сегодня вечером"
              : mode === "date"
                ? `События на ${formatRuDate(`${date}T12:00:00+03:00`)}`
                : "Ближайшие события Сочи"}
        </h2>
        <span className="muted tabular">
          {loading ? "Обновляем…" : `${data.events.length} в афише`}
        </span>
      </div>

      {data.events.length ? (
        <div className="grid">
          {data.events.map((ev, index) => {
            const isFav = favIds.has(`event:${ev.id}`);
            return (
              <article
                key={ev.id}
                className="card-interactive"
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest("a, button")) return;
                  router.push(`/events/${ev.slug}`);
                }}
              >
                <Link href={`/events/${ev.slug}`}>
                  <Artwork index={index} photo={ev.coverPhoto} alt={ev.name} />
                </Link>
                <div className="card-body">
                  <div className="row spread">
                    <div className="meta-line">
                      <span className="meta-accent">{ev.categoryLabel}</span>
                      <span>·</span>
                      <span>{ev.ageLabel}</span>
                      {ev.priceRub > 0 ? (
                        <>
                          <span>·</span>
                          <span className="tabular">{ev.priceRub} ₽</span>
                        </>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={
                        isFav ? "Убрать из избранного" : "Сохранить в избранное"
                      }
                      onClick={(e) => {
                        e.stopPropagation();
                        void toggleFavorite("event", ev.id);
                      }}
                    >
                      <Heart
                        size={16}
                        fill={isFav ? "var(--primary)" : "none"}
                        color={isFav ? "var(--primary)" : "currentColor"}
                      />
                    </button>
                  </div>

                  <Link href={`/events/${ev.slug}`}>
                    <h3>{ev.name}</h3>
                  </Link>

                  <div className="meta-line tabular">
                    <Calendar size={13} />
                    <span>{formatRuDate(ev.startsAt)}</span>
                    <span>·</span>
                    <span>
                      {formatRuTime(ev.startsAt)}–{formatRuTime(ev.endsAt)}
                    </span>
                  </div>

                  <div className="meta-line">
                    <MapPin size={13} />
                    <span>{ev.venueName}</span>
                    <span>·</span>
                    <span>{ev.venueDistrict}</span>
                    <span>·</span>
                    <span className="tabular">{ev.distanceKm} км</span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="card stack">
          <h3>Подходящих событий сейчас нет</h3>
          <p className="muted">
            В режиме «Сейчас» закрытые места и завершившиеся события скрываются.
            Переключитесь на «Сегодня вечером» или «Все ближайшие».
          </p>
          <div className="row">
            <button
              type="button"
              onClick={() => {
                setMode("all");
                setCategory("");
                setDistrict("");
                setQ("");
                setMaxDistanceKm("");
              }}
            >
              Показать все ближайшие
            </button>
          </div>
        </div>
      )}

      <YandexMapPanel
        venues={data.venues}
        userCoords={userCoords}
        onLocate={handleLocate}
        locating={locating}
      />

      <section className="section stack">
        <div className="row spread">
          <h2>Заведения Сочи</h2>
          <span className="muted tabular">{data.venues.length} площадок</span>
        </div>

        <div className="grid">
          {data.venues.map((v, index) => {
            const isFav = favIds.has(`venue:${v.id}`);
            return (
              <article
                key={v.id}
                className="card-interactive"
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest("a, button")) return;
                  router.push(`/venues/${v.slug}`);
                }}
              >
                <Link href={`/venues/${v.slug}`}>
                  <Artwork index={index + 1} photo={v.coverPhoto} alt={v.name} />
                </Link>
                <div className="card-body">
                  <div className="row spread">
                    <div className="meta-line">
                      <span>{v.kind}</span>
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
                    </div>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={
                        isFav ? "Убрать из избранного" : "Сохранить в избранное"
                      }
                      onClick={(e) => {
                        e.stopPropagation();
                        void toggleFavorite("venue", v.id);
                      }}
                    >
                      <Heart
                        size={16}
                        fill={isFav ? "var(--primary)" : "none"}
                        color={isFav ? "var(--primary)" : "currentColor"}
                      />
                    </button>
                  </div>

                  <Link href={`/venues/${v.slug}`}>
                    <h3>{v.name}</h3>
                  </Link>

                  <p className="muted">{v.entryInfo}</p>

                  <div className="meta-line tabular">
                    <span>{v.district}</span>
                    <span>·</span>
                    <span>{v.distanceKm} км</span>
                    <span>·</span>
                    <span>~{v.etaAutoMin} мин на авто</span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
