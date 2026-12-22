"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Bell,
  Calendar,
  CheckCircle2,
  Heart,
  LogOut,
  QrCode,
  Shield,
  Trash2,
} from "lucide-react";
import { authFetch } from "../lib/firebase.ts";
import {
  loadCachedQrPasses,
  saveCachedQrPasses,
  type CachedQrPass,
} from "../lib/offline-cache.ts";
import { formatRuDate, formatRuTime } from "../lib/sochi-time.ts";
import { useAppAuth } from "./AuthProvider.tsx";
import { PWAInstallButton } from "./PWAInstall.tsx";

type CabinetData = {
  user: {
    id: number;
    email: string;
    displayName: string;
    phone: string;
    ageConfirmed: boolean;
    notificationsEnabled: boolean;
    pushOffersEnabled: boolean;
    pushBookingsEnabled: boolean;
  };
  isAdmin: boolean;
  canClaimInitialAdmin: boolean;
  employee: {
    id: number;
    venueId: number;
    roleSlug: string;
    name: string;
  } | null;
  favorites: {
    venues: { id: number; slug: string; name: string; district: string }[];
    events: { id: number; slug: string; name: string; startsAt: string }[];
  };
  qrPasses: CachedQrPass[];
  visits: {
    id: number;
    venueName: string;
    venueSlug: string;
    eventName: string | null;
    verifiedAt: string;
  }[];
  bookings: {
    id: number;
    venueName: string;
    venueSlug: string;
    eventName: string | null;
    visitAt: string;
    alternativeAt: string | null;
    guests: number;
    status: string;
  }[];
  notifications: {
    id: number;
    title: string;
    body: string;
    isRead: boolean;
    createdAt: string;
  }[];
};

const BOOKING_STATUS_LABELS: Record<string, string> = {
  pending: "Ожидает подтверждения",
  confirmed: "Подтверждена",
  alternative_proposed: "Предложено новое время",
  declined: "Отклонена",
  cancelled_by_guest: "Отменена вами",
  cancelled_by_venue: "Отменена заведением",
  completed: "Состоялась",
  no_show: "Неявка",
};

export function UserCabinet() {
  const { user, ready, openSignInModal, signOut, signingIn } = useAppAuth();
  const [data, setData] = useState<CabinetData | null>(null);
  const [cachedQr, setCachedQr] = useState<CachedQrPass[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [pushOffersEnabled, setPushOffersEnabled] = useState(true);
  const [pushBookingsEnabled, setPushBookingsEnabled] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setCachedQr(loadCachedQrPasses());
  }, []);

  const loadCabinet = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError("");
    try {
      const res = await authFetch("/api/me");
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Ошибка загрузки профиля");
      const cab = json as CabinetData;
      setData(cab);
      setDisplayName(cab.user.displayName);
      setPhone(cab.user.phone || "");
      setNotificationsEnabled(cab.user.notificationsEnabled);
      setPushOffersEnabled(cab.user.pushOffersEnabled);
      setPushBookingsEnabled(cab.user.pushBookingsEnabled);
      saveCachedQrPasses(cab.qrPasses);
      setCachedQr(cab.qrPasses.filter((p) => p.status === "active"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Нет связи с сервером");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (ready && user) void loadCabinet();
  }, [ready, user, loadCabinet]);

  async function saveProfile() {
    setError("");
    setNotice("");
    const res = await authFetch("/api/me", {
      method: "PATCH",
      body: JSON.stringify({
        displayName,
        phone,
        notificationsEnabled,
        pushOffersEnabled,
        pushBookingsEnabled,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.message || "Не удалось сохранить профиль");
      return;
    }
    setNotice("Настройки профиля сохранены.");
    await loadCabinet();
  }

  async function markRead() {
    await authFetch("/api/notifications/read", { method: "POST" });
    await loadCabinet();
  }

  async function bookingAction(
    id: number,
    action: "cancel_guest" | "accept_alternative",
  ) {
    const res = await authFetch(`/api/me/bookings/${id}/${action}`, {
      method: "POST",
      body: JSON.stringify({}),
    });
    if (!res.ok) {
      const json = await res.json();
      setError(json.message || "Ошибка обновления брони");
      return;
    }
    await loadCabinet();
  }

  async function claimAdmin() {
    const res = await authFetch("/api/auth/claim-admin", { method: "POST" });
    if (!res.ok) {
      const json = await res.json();
      setError(json.message || "Не удалось назначить администратора");
      return;
    }
    setNotice("Вы назначены администратором платформы TuSochi.");
    await loadCabinet();
  }

  async function deleteAccount() {
    const res = await authFetch("/api/me", { method: "DELETE" });
    if (res.ok) {
      await signOut();
      setData(null);
    }
  }

  if (!ready) return <p className="muted">Проверяем авторизацию…</p>;

  if (!user) {
    return (
      <div className="stack">
        <div className="card stack" style={{ maxWidth: 560 }}>
          <h1>Личный кабинет TuSochi</h1>
          <p className="muted">
            Войдите через Google, чтобы сохранять избранные площадки,
            получать одноразовые QR-коды «Я иду» и отслеживать брони столиков.
          </p>
          <div className="row">
            <button
              type="button"
              className="button"
              disabled={signingIn}
              onClick={openSignInModal}
            >
              {signingIn ? "Входим…" : "Войти в аккаунт"}
            </button>
            <Link href="/partner" className="button secondary">
              Для заведений
            </Link>
            <PWAInstallButton />
          </div>
        </div>

        {cachedQr.length > 0 && (
          <section className="stack">
            <h2>Сохранённые офлайн QR-проходки</h2>
            <div className="grid">
              {cachedQr.map((pass) => (
                <div key={pass.id} className="card stack">
                  {pass.venueSlug ? (
                    <Link href={`/venues/${pass.venueSlug}`}>
                      <h3>{pass.venueName || "Площадка TuSochi"}</h3>
                    </Link>
                  ) : (
                    <h3>{pass.venueName || "Площадка TuSochi"}</h3>
                  )}
                  {pass.eventName && <p className="muted">{pass.eventName}</p>}
                  <div className="qr-box">
                    <div dangerouslySetInnerHTML={{ __html: pass.qrSvg }} />
                    <strong className="mono">{pass.shortCode}</strong>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="row spread">
        <div>
          <h1>{data?.user.displayName || user.displayName || "Профиль"}</h1>
          <p className="muted">{data?.user.email || user.email}</p>
        </div>
        <div className="row">
          <PWAInstallButton />
          <Link href="/partner" className="button secondary">
            {data?.employee
              ? `Кабинет заведения (${data.employee.roleSlug})`
              : "Подключить заведение"}
          </Link>
          {data?.isAdmin && (
            <Link href="/admin" className="button secondary">
              Админ-панель
            </Link>
          )}
          <button
            type="button"
            className="button secondary"
            onClick={() => void signOut()}
          >
            <LogOut size={16} />
            <span>Выйти</span>
          </button>
        </div>
      </div>

      {data?.canClaimInitialAdmin && (
        <div className="notice row spread">
          <div>
            <strong>Первый запуск платформы:</strong> администратор ещё не
            назначен.
          </div>
          <button
            type="button"
            className="button button-compact"
            onClick={() => void claimAdmin()}
          >
            <Shield size={15} />
            <span>Стать администратором</span>
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {notice && <div className="notice">{notice}</div>}
      {loading && !data && <p className="muted">Загружаем данные кабинета…</p>}

      {data && (
        <>
          <section className="stack">
            <div className="row">
              <QrCode size={20} className="accent" />
              <h2>Мои QR-проходки «Я иду»</h2>
            </div>
            {data.qrPasses.length ? (
              <div className="grid">
                {data.qrPasses.map((p) => (
                  <div key={p.id} className="card stack">
                    <div className="row spread">
                      {p.venueSlug ? (
                        <Link href={`/venues/${p.venueSlug}`}>
                          <strong>{p.venueName}</strong>
                        </Link>
                      ) : (
                        <strong>{p.venueName}</strong>
                      )}
                      <span
                        className={
                          p.status === "active"
                            ? "status-text status-open"
                            : "muted"
                        }
                      >
                        {p.status === "active"
                          ? "Активен"
                          : p.status === "used"
                            ? "Использован"
                            : "Истёк"}
                      </span>
                    </div>
                    {p.eventName && <p className="muted">{p.eventName}</p>}
                    {p.status === "active" && p.qrSvg ? (
                      <div className="qr-box">
                        <div dangerouslySetInnerHTML={{ __html: p.qrSvg }} />
                        <strong className="mono">{p.shortCode}</strong>
                        <small>
                          До {formatRuDate(p.expiresAt)}{" "}
                          {formatRuTime(p.expiresAt)}
                        </small>
                      </div>
                    ) : (
                      <p className="mono muted">Код: {p.shortCode}</p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted">
                Откройте карточку заведения или события и нажмите «Я иду ·
                Получить QR-код».
              </p>
            )}
          </section>

          <section className="section stack">
            <div className="row">
              <Calendar size={20} className="accent" />
              <h2>Бронирования столиков</h2>
            </div>
            {data.bookings.length ? (
              <div className="grid-2">
                {data.bookings.map((b) => (
                  <div key={b.id} className="card stack">
                    <div className="row spread">
                      <Link href={`/venues/${b.venueSlug}`}>
                        <strong>{b.venueName}</strong>
                      </Link>
                      <span className="status-text status-info">
                        {BOOKING_STATUS_LABELS[b.status] ?? b.status}
                      </span>
                    </div>
                    <div className="meta-line tabular">
                      <span>
                        {formatRuDate(b.visitAt)} · {formatRuTime(b.visitAt)}{" "}
                        (МСК)
                      </span>
                      <span>·</span>
                      <span>Гостей: {b.guests}</span>
                    </div>
                    {b.alternativeAt && (
                      <div className="notice">
                        Новое время: {formatRuDate(b.alternativeAt)}{" "}
                        {formatRuTime(b.alternativeAt)}
                      </div>
                    )}
                    <div className="row">
                      {b.status === "alternative_proposed" && (
                        <button
                          type="button"
                          className="button button-compact"
                          onClick={() =>
                            void bookingAction(b.id, "accept_alternative")
                          }
                        >
                          Согласиться
                        </button>
                      )}
                      {["pending", "confirmed", "alternative_proposed"].includes(
                        b.status,
                      ) && (
                        <button
                          type="button"
                          className="button secondary button-compact"
                          onClick={() =>
                            void bookingAction(b.id, "cancel_guest")
                          }
                        >
                          Отменить бронь
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted">Пока нет заявок на бронирование.</p>
            )}
          </section>

          <section id="saved" className="section stack">
            <div className="row">
              <Heart size={20} className="accent" />
              <h2>Избранное</h2>
            </div>
            {data.favorites.venues.length || data.favorites.events.length ? (
              <div className="grid">
                {data.favorites.events.map((ev) => (
                  <Link
                    key={`e-${ev.id}`}
                    href={`/events/${ev.slug}`}
                    className="card stack"
                  >
                    <span className="meta-accent">Событие</span>
                    <strong>{ev.name}</strong>
                    <span className="muted tabular">
                      {formatRuDate(ev.startsAt)} · {formatRuTime(ev.startsAt)}
                    </span>
                  </Link>
                ))}
                {data.favorites.venues.map((v) => (
                  <Link
                    key={`v-${v.id}`}
                    href={`/venues/${v.slug}`}
                    className="card stack"
                  >
                    <span className="meta-accent">Заведение</span>
                    <strong>{v.name}</strong>
                    <span className="muted">{v.district}</span>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="muted">
                Сохраняйте площадки и события сердечком в афише.
              </p>
            )}
          </section>

          <section className="section grid-2">
            <div className="card stack">
              <div className="row spread">
                <div className="row">
                  <Bell size={18} className="accent" />
                  <h3>Уведомления</h3>
                </div>
                <button
                  type="button"
                  className="button secondary button-compact"
                  onClick={() => void markRead()}
                >
                  Прочитано
                </button>
              </div>
              {data.notifications.length ? (
                data.notifications.map((n) => (
                  <div key={n.id} className="history-item">
                    <strong>{n.title}</strong> — {n.body}
                  </div>
                ))
              ) : (
                <p className="muted">Новых уведомлений нет.</p>
              )}
            </div>

            <div className="card stack">
              <div className="row">
                <CheckCircle2 size={18} className="accent" />
                <h3>История посещений</h3>
              </div>
              {data.visits.length ? (
                data.visits.map((v) => (
                  <div key={v.id} className="history-item tabular">
                    <strong>{v.venueName}</strong> ·{" "}
                    {v.eventName || "Визит по QR"} ·{" "}
                    {formatRuDate(v.verifiedAt)} {formatRuTime(v.verifiedAt)}
                  </div>
                ))
              ) : (
                <p className="muted">
                  Подтверждённые посещения появятся после сканирования вашего QR
                  в заведении.
                </p>
              )}
            </div>
          </section>

          <section className="section grid-2">
            <form
              className="card stack"
              onSubmit={(e) => {
                e.preventDefault();
                void saveProfile();
              }}
            >
              <h3>Профиль и push-уведомления</h3>
              <label>
                Имя
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                />
              </label>
              <label>
                Телефон
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+7 (999) 000-00-00"
                />
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={notificationsEnabled}
                  onChange={(e) => setNotificationsEnabled(e.target.checked)}
                />
                <span>Включить уведомления платформы</span>
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={pushOffersEnabled}
                  onChange={(e) => setPushOffersEnabled(e.target.checked)}
                />
                <span>Анонсы вечеринок и спецпредложения</span>
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={pushBookingsEnabled}
                  onChange={(e) => setPushBookingsEnabled(e.target.checked)}
                />
                <span>Статусы бронирования столиков</span>
              </label>
              <button type="submit" className="button">
                Сохранить настройки
              </button>
            </form>

            <div className="card stack">
              <h3>Удаление аккаунта</h3>
              <p className="muted">
                Вы можете в любой момент удалить свой профиль, историю броней,
                избранное и активные QR-проходки из базы данных.
              </p>
              {!confirmDelete ? (
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2 size={16} />
                  <span>Удалить аккаунт и данные</span>
                </button>
              ) : (
                <div className="row">
                  <button
                    type="button"
                    className="button danger"
                    onClick={() => void deleteAccount()}
                  >
                    Подтвердить удаление
                  </button>
                  <button
                    type="button"
                    className="button secondary"
                    onClick={() => setConfirmDelete(false)}
                  >
                    Отмена
                  </button>
                </div>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
