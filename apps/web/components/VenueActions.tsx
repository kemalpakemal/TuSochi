"use client";

import { useEffect, useState } from "react";
import {
  Flag,
  Heart,
  Navigation,
  Phone,
  QrCode,
  ExternalLink,
} from "lucide-react";
import { authFetch, optionalAuthFetch } from "../lib/firebase.ts";
import {
  loadCachedQrPasses,
  upsertCachedQrPass,
  type CachedQrPass,
} from "../lib/offline-cache.ts";
import {
  buildYandexMapsRouteUrl,
  buildYandexNavigatorUrl,
  formatRuDate,
  formatRuTime,
} from "../lib/sochi-time.ts";
import { useAppAuth } from "./AuthProvider.tsx";

export function VenueActions({
  venueId,
  venueSlug,
  venueName,
  venueAddress,
  phone,
  latitude,
  longitude,
  eventId,
  eventName,
  isEventExpired = false,
}: {
  venueId: number;
  venueSlug: string;
  venueName: string;
  venueAddress: string;
  phone: string;
  latitude: number;
  longitude: number;
  eventId?: number;
  eventName?: string;
  isEventExpired?: boolean;
}) {
  const { user, openSignInModal } = useAppAuth();
  const [favorited, setFavorited] = useState(false);
  const [qrPass, setQrPass] = useState<CachedQrPass | null>(null);
  const [busyQr, setBusyQr] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reason, setReason] = useState("Неактуальное расписание");
  const [details, setDetails] = useState("");
  const [reportDone, setReportDone] = useState(false);
  const [callNotice, setCallNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    void optionalAuthFetch("/api/analytics/track", {
      method: "POST",
      body: JSON.stringify({
        eventType: eventId ? "event_view" : "venue_view",
        venueId,
        eventId,
      }),
    }).catch(() => {});
  }, [venueId, eventId]);

  useEffect(() => {
    const cached = loadCachedQrPasses().find(
      (p) =>
        p.venueSlug === venueSlug &&
        (!eventName || p.eventName === eventName),
    );
    if (cached) setQrPass(cached);
  }, [venueSlug, eventName]);

  useEffect(() => {
    if (!user) return;
    void optionalAuthFetch("/api/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((cab) => {
        if (!cab?.favorites?.items) return;
        const targetType = eventId ? "event" : "venue";
        const targetId = eventId ?? venueId;
        const found = cab.favorites.items.some(
          (item: { entityType: string; entityId: number }) =>
            item.entityType === targetType && item.entityId === targetId,
        );
        setFavorited(found);
      })
      .catch(() => {});
  }, [user, venueId, eventId]);

  function track(eventType: "call_click" | "route_click") {
    void optionalAuthFetch("/api/analytics/track", {
      method: "POST",
      body: JSON.stringify({ eventType, venueId, eventId }),
    }).catch(() => {});
  }

  function openNavigatorRoute(e: React.MouseEvent<HTMLAnchorElement>) {
    track("route_click");
    const webUrl = buildYandexMapsRouteUrl(null, null, latitude, longitude);
    const naviUrl = buildYandexNavigatorUrl(null, null, latitude, longitude);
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

  async function handleQr() {
    if (isEventExpired) return;
    setError("");
    if (!user) {
      openSignInModal();
      return;
    }
    setBusyQr(true);
    try {
      const res = await authFetch("/api/qr-passes", {
        method: "POST",
        body: JSON.stringify({ venueId, eventId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Не удалось выдать QR-код");
      const pass: CachedQrPass = {
        id: json.id,
        shortCode: json.shortCode,
        status: json.status,
        expiresAt: json.expiresAt,
        venueName,
        venueSlug,
        venueAddress,
        eventName: eventName ?? null,
        qrSvg: json.qrSvg,
      };
      setQrPass(pass);
      upsertCachedQrPass(pass);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка выдачи QR-кода");
    } finally {
      setBusyQr(false);
    }
  }

  async function handleFavorite() {
    setError("");
    if (!user) {
      openSignInModal();
      return;
    }
    const res = await authFetch("/api/favorites/toggle", {
      method: "POST",
      body: JSON.stringify({
        entityType: eventId ? "event" : "venue",
        entityId: eventId ?? venueId,
      }),
    });
    if (res.ok) {
      const json = (await res.json()) as { favorited: boolean };
      setFavorited(json.favorited);
    }
  }

  async function submitComplaint() {
    setError("");
    const res = await optionalAuthFetch("/api/complaints", {
      method: "POST",
      body: JSON.stringify({
        entityType: eventId ? "event" : "venue",
        entityId: eventId ?? venueId,
        reason,
        details,
      }),
    });
    if (!res.ok) {
      const json = await res.json();
      setError(json.message || "Не удалось отправить обращение");
      return;
    }
    setReportDone(true);
    setReportOpen(false);
    setDetails("");
  }

  return (
    <div className="card stack">
      <h3>Посещение и маршрут</h3>

      <div className="row">
        <button
          type="button"
          className="button"
          disabled={busyQr || isEventExpired}
          onClick={() => void handleQr()}
        >
          <QrCode size={17} />
          <span>
            {isEventExpired
              ? "Мероприятие завершено"
              : busyQr
                ? "Формируем QR…"
                : qrPass
                  ? "Обновить QR-проходку"
                  : "Я иду · Получить QR-код"}
          </span>
        </button>

        <button
          type="button"
          className="button secondary"
          onClick={() => void handleFavorite()}
        >
          <Heart
            size={16}
            fill={favorited ? "var(--primary)" : "none"}
            color={favorited ? "var(--primary)" : "currentColor"}
          />
          <span>{favorited ? "В избранном" : "В избранное"}</span>
        </button>
      </div>

      {qrPass && (
        <div className="stack">
          <div className="qr-box">
            <div dangerouslySetInnerHTML={{ __html: qrPass.qrSvg }} />
            <strong className="mono">{qrPass.shortCode}</strong>
            <small>
              Действует до {formatRuDate(qrPass.expiresAt)}{" "}
              {formatRuTime(qrPass.expiresAt)} (МСК)
            </small>
          </div>
          <p className="muted">
            Одноразовый QR-код сохранён на устройстве и откроется даже без
            интернета. Покажите его сотруднику на входе.
          </p>
        </div>
      )}

      <div className="row">
        <a
          className="button secondary"
          href={buildYandexMapsRouteUrl(null, null, latitude, longitude)}
          target="_blank"
          rel="noreferrer"
          onClick={openNavigatorRoute}
        >
          <Navigation size={16} />
          <span>В путь (Навигатор)</span>
        </a>

        <a
          className="button secondary"
          href={buildYandexMapsRouteUrl(null, null, latitude, longitude)}
          target="_blank"
          rel="noreferrer"
          onClick={() => track("route_click")}
        >
          <ExternalLink size={16} />
          <span>Яндекс Карты</span>
        </a>

        {phone && (
          <a
            className="button secondary"
            href={`tel:${phone.replace(/[^\d+]/g, "")}`}
            onClick={() => {
              track("call_click");
              setCallNotice(`Телефон площадки: ${phone}`);
            }}
          >
            <Phone size={16} />
            <span>Позвонить</span>
          </a>
        )}
      </div>

      {callNotice && <div className="notice mono">{callNotice}</div>}

      {reportDone ? (
        <p className="status-text status-open">
          Обращение передано модераторам TuSochi. Спасибо!
        </p>
      ) : !reportOpen ? (
        <div>
          <button
            type="button"
            className="button secondary button-compact"
            onClick={() => setReportOpen(true)}
          >
            <Flag size={14} />
            <span>Сообщить об ошибке или жалобе</span>
          </button>
        </div>
      ) : (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            void submitComplaint();
          }}
        >
          <label>
            Причина обращения
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            >
              <option value="Неактуальное расписание">
                Неактуальное расписание
              </option>
              <option value="Неверные контакты или адрес">
                Неверные контакты или адрес
              </option>
              <option value="Нарушение правил платформы">
                Нарушение правил платформы
              </option>
            </select>
          </label>
          <label>
            Комментарий
            <textarea
              placeholder="Опишите проблему…"
              value={details}
              onChange={(e) => setDetails(e.target.value)}
            />
          </label>
          <div className="row">
            <button type="submit" className="button button-compact">
              Отправить
            </button>
            <button
              type="button"
              className="button secondary button-compact"
              onClick={() => setReportOpen(false)}
            >
              Отмена
            </button>
          </div>
        </form>
      )}

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  );
}
