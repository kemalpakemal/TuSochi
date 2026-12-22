"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  Building2,
  CalendarPlus,
  Check,
  QrCode,
  Sparkles,
  Users,
} from "lucide-react";
import { authFetch, optionalAuthFetch } from "../lib/firebase.ts";
import {
  formatMinutesLabel,
  formatRuDate,
  formatRuTime,
  localMoscowToUtc,
  moscowDateString,
  SOCHI_DISTRICTS,
} from "../lib/sochi-time.ts";
import { useAppAuth } from "./AuthProvider.tsx";
import { PhotoEditor } from "./PhotoEditor.tsx";

type BusinessData = {
  roleSlug: string;
  permissions: string[];
  partner: { id: number; name: string; status: string };
  venue: {
    id: number;
    slug?: string;
    name: string;
    kind: string;
    district: string;
    address: string;
    description: string;
    phone: string;
    ageLimit: string;
    entryInfo: string;
    specialOffers: string;
    rules: string;
    acceptsBookings: boolean;
    maxGuests: number;
    status: string;
    coverPhoto: string;
  };
  hours: {
    dayOfWeek: number;
    openMinutes: number;
    closeMinutes: number;
    isClosed: boolean;
  }[];
  media: { id: number; kind: string; url: string; caption: string }[];
  categories: { slug: string; label: string }[];
  events: {
    id: number;
    name: string;
    description: string;
    artist: string;
    startsAt: string;
    endsAt: string;
    entryInfo: string;
    priceRub: number;
    specialOffers: string;
    status: string;
    categorySlug: string;
    categoryLabel: string;
    coverPhoto: string;
  }[];
  bookings: {
    id: number;
    visitAt: string;
    guests: number;
    guestName: string;
    guestPhone: string;
    comment: string;
    status: string;
  }[];
  employees: {
    id: number;
    email: string;
    name: string;
    roleSlug: string;
    isActive: boolean;
  }[];
  visits: {
    id: number;
    verifiedAt: string;
    guestName: string;
    eventName: string;
  }[];
  subscription: { plan: string; priceRub: number; status: string };
  analytics: {
    venueViews: number;
    eventViews: number;
    favorites: number;
    calls: number;
    routes: number;
    qrIssued: number;
    visitsConfirmed: number;
    bookingsTotal: number;
    bookingsConfirmed: number;
    conversionPercent: number;
  };
};

type TabKey = "qr" | "bookings" | "events" | "venue" | "analytics" | "staff";
const DAY_NAMES = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];

function minutesToTimeStr(min: number): string {
  const safe = Math.max(0, Math.min(1439, min === 1440 ? 1439 : min));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function timeStrToMinutes(val: string): number {
  const [h, m] = val.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function BusinessPortal({
  defaultTab = "qr",
}: {
  defaultTab?: TabKey;
}) {
  const { user, ready, openSignInModal, signingIn } = useAppAuth();
  const [tab, setTab] = useState<TabKey>(defaultTab);
  const [data, setData] = useState<BusinessData | null>(null);
  const [noAccessMsg, setNoAccessMsg] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  // Partner application form
  const [appVenueName, setAppVenueName] = useState("");
  const [appKind, setAppKind] = useState("Бар / Клуб");
  const [appDistrict, setAppDistrict] = useState<string>(SOCHI_DISTRICTS[0]);
  const [appAddress, setAppAddress] = useState("");
  const [appContactName, setAppContactName] = useState("");
  const [appPhone, setAppPhone] = useState("");
  const [appEmail, setAppEmail] = useState("");
  const [appDesc, setAppDesc] = useState("");
  const [appSent, setAppSent] = useState(false);

  // QR Scanner
  const [qrInput, setQrInput] = useState("");
  const [qrResult, setQrResult] = useState<{
    guestName: string;
    eventName: string;
    shortCode: string;
  } | null>(null);

  // Booking alternative time input
  const [altDate, setAltDate] = useState(() => moscowDateString());
  const [altTime, setAltTime] = useState("21:00");

  // Event creation
  const [evName, setEvName] = useState("");
  const [evCategory, setEvCategory] = useState("parties");
  const [evArtist, setEvArtist] = useState("");
  const [evDesc, setEvDesc] = useState("");
  const [evDate, setEvDate] = useState(() => moscowDateString());
  const [evStartTime, setEvStartTime] = useState("22:00");
  const [evEndDate, setEvEndDate] = useState(() =>
    moscowDateString(new Date(Date.now() + 86400000)),
  );
  const [evEndTime, setEvEndTime] = useState("03:00");
  const [evEntry, setEvEntry] = useState("Вход свободный");
  const [evPrice, setEvPrice] = useState(0);
  const [evOffers, setEvOffers] = useState("");
  const [evPhotos, setEvPhotos] = useState<string[]>(["/images/venue-dj.jpg"]);

  // Venue edit state
  const [vForm, setVForm] = useState<BusinessData["venue"] | null>(null);
  const [hoursDraft, setHoursDraft] = useState<BusinessData["hours"]>([]);
  const [mediaUrl, setMediaUrl] = useState("");
  const [mediaCaption, setMediaCaption] = useState("");

  // Employee creation
  const [empEmail, setEmpEmail] = useState("");
  const [empName, setEmpName] = useState("");
  const [empRole, setEmpRole] = useState<
    "partner_manager" | "partner_smm" | "partner_staff"
  >("partner_staff");

  const loadDashboard = useCallback(async () => {
    if (!user) return;
    setError("");
    setNoAccessMsg("");
    try {
      const res = await authFetch("/api/business");
      const json = await res.json();
      if (res.status === 403) {
        setData(null);
        setNoAccessMsg(json.message);
        return;
      }
      if (!res.ok) throw new Error(json.message || "Ошибка загрузки кабинета");
      const biz = json as BusinessData;
      setData(biz);
      setVForm(biz.venue);
      setHoursDraft(biz.hours);
      if (biz.categories[0]) {
        setEvCategory((prev) => prev || biz.categories[0].slug);
      }
      if (!biz.permissions.includes("qr.scan") && biz.permissions.includes("event.manage")) {
        setTab("events");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка сети");
    }
  }, [user]);

  useEffect(() => {
    if (ready && user) {
      setAppEmail((prev) => prev || user.email || "");
      setAppContactName((prev) => prev || user.displayName || "");
      void loadDashboard();
    }
  }, [ready, user, loadDashboard]);

  async function submitApplication() {
    setBusy(true);
    setError("");
    try {
      const res = await optionalAuthFetch("/api/partner-applications", {
        method: "POST",
        body: JSON.stringify({
          venueName: appVenueName,
          kind: appKind,
          city: "Сочи",
          district: appDistrict,
          address: appAddress,
          contactName: appContactName,
          contactPhone: appPhone,
          contactEmail: appEmail,
          description: appDesc,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Ошибка отправки заявки");
      setAppSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка отправки заявки");
    } finally {
      setBusy(false);
    }
  }

  async function verifyQr() {
    setBusy(true);
    setError("");
    setQrResult(null);
    try {
      const res = await authFetch("/api/business/qr/verify", {
        method: "POST",
        body: JSON.stringify({ code: qrInput }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "QR-код не подтверждён");
      setQrResult(json);
      setQrInput("");
      await loadDashboard();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка сканера");
    } finally {
      setBusy(false);
    }
  }

  async function handleBooking(
    id: number,
    action:
      | "confirm"
      | "decline"
      | "alternative"
      | "cancel_venue"
      | "complete"
      | "no_show",
  ) {
    setBusy(true);
    setError("");
    try {
      const body: { alternativeAt?: string } = {};
      if (action === "alternative") {
        body.alternativeAt = localMoscowToUtc(altDate, altTime).toISOString();
      }
      const res = await authFetch(`/api/business/bookings/${id}/${action}`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Ошибка смены статуса");
      setNotice("Статус бронирования обновлён.");
      await loadDashboard();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка бронирования");
    } finally {
      setBusy(false);
    }
  }

  async function createEvent() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const startsAt = localMoscowToUtc(evDate, evStartTime).toISOString();
      const endsAt = localMoscowToUtc(evEndDate, evEndTime).toISOString();
      const res = await authFetch("/api/business/events", {
        method: "POST",
        body: JSON.stringify({
          name: evName,
          description: evDesc,
          categorySlug: evCategory,
          artist: evArtist,
          startsAt,
          endsAt,
          entryInfo: evEntry,
          priceRub: Number(evPrice) || 0,
          specialOffers: evOffers,
          coverPhoto: evPhotos[0] || "/images/venue-dj.jpg",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Не удалось создать событие");
      setNotice("Мероприятие создано и отправлено на модерацию.");
      setEvName("");
      setEvDesc("");
      setEvArtist("");
      await loadDashboard();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка публикации");
    } finally {
      setBusy(false);
    }
  }

  async function saveVenue() {
    if (!vForm) return;
    setBusy(true);
    setError("");
    try {
      const res = await authFetch("/api/business/venue", {
        method: "PATCH",
        body: JSON.stringify(vForm),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Ошибка обновления профиля");
      setNotice("Профиль заведения отправлен на проверку модератору.");
      await loadDashboard();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка сохранения");
    } finally {
      setBusy(false);
    }
  }

  async function saveHours() {
    setBusy(true);
    setError("");
    try {
      const res = await authFetch("/api/business/hours", {
        method: "PUT",
        body: JSON.stringify({ hours: hoursDraft }),
      });
      if (!res.ok) {
        const json = await res.json();
        throw new Error(json.message || "Ошибка расписания");
      }
      setNotice("Часы работы обновлены.");
      await loadDashboard();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка сохранения графика");
    } finally {
      setBusy(false);
    }
  }

  async function addMedia() {
    if (!mediaUrl.trim()) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await authFetch("/api/business/media", {
        method: "POST",
        body: JSON.stringify({
          kind: "photo",
          url: mediaUrl.trim(),
          caption: mediaCaption.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Не удалось добавить фото");
      setMediaUrl("");
      setMediaCaption("");
      setNotice("Фото добавлено в галерею площадки.");
      await loadDashboard();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка загрузки медиа");
    } finally {
      setBusy(false);
    }
  }

  async function addEmployee() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await authFetch("/api/business/employees", {
        method: "POST",
        body: JSON.stringify({
          email: empEmail,
          name: empName,
          roleSlug: empRole,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || "Не удалось добавить сотрудника");
      }
      setEmpEmail("");
      setEmpName("");
      setNotice(
        "Сотрудник добавлен. После входа по этому email он получит доступ.",
      );
      await loadDashboard();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка добавления сотрудника");
    } finally {
      setBusy(false);
    }
  }

  async function switchSubscription(plan: "free" | "pro") {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await authFetch("/api/business/subscription", {
        method: "POST",
        body: JSON.stringify({ plan }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Не удалось сменить тариф");
      setNotice(
        plan === "pro"
          ? "Подключён тариф PRO (5 000 ₽/мес): повышенный приоритет на карте и в афише."
          : "Активирован базовый тариф Free.",
      );
      await loadDashboard();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка смены тарифа");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <div className="row spread">
        <div>
          <h1>TuSochi Business</h1>
          <p className="muted">
            Кабинет заведения: QR-визиты, бронирования, афиша событий, расписание и
            аналитика посещаемости.
          </p>
        </div>
        {!user && ready && (
          <button
            type="button"
            className="button"
            disabled={signingIn}
            onClick={openSignInModal}
          >
            {signingIn ? "Вход…" : "Войти как партнёр"}
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {notice && <div className="notice">{notice}</div>}

      {data ? (
        <div className="stack">
          <div className="card row spread">
            <div>
              <div className="row">
                <strong>{data.venue.name}</strong>
                {data.venue.slug && (
                  <Link
                    href={`/venues/${data.venue.slug}`}
                    className="meta-accent"
                  >
                    Открыть карточку ↗
                  </Link>
                )}
              </div>
              <div className="meta-line">
                <span>{data.venue.district}</span>
                <span>·</span>
                <span>Роль: {data.roleSlug}</span>
                <span>·</span>
                <span>
                  Тариф:{" "}
                  {data.subscription.plan === "pro" ? "PRO (5 000 ₽/мес)" : "Free"}
                </span>
              </div>
            </div>

            <div className="segmented">
              {data.permissions.includes("qr.scan") && (
                <button
                  type="button"
                  aria-pressed={tab === "qr"}
                  onClick={() => setTab("qr")}
                >
                  QR-сканер
                </button>
              )}
              {data.permissions.includes("booking.manage") && (
                <button
                  type="button"
                  aria-pressed={tab === "bookings"}
                  onClick={() => setTab("bookings")}
                >
                  Брони ({data.bookings.length})
                </button>
              )}
              {data.permissions.includes("event.manage") && (
                <button
                  type="button"
                  aria-pressed={tab === "events"}
                  onClick={() => setTab("events")}
                >
                  События ({data.events.length})
                </button>
              )}
              {data.permissions.includes("venue.edit") && (
                <button
                  type="button"
                  aria-pressed={tab === "venue"}
                  onClick={() => setTab("venue")}
                >
                  Заведение
                </button>
              )}
              {data.permissions.includes("analytics.view") && (
                <button
                  type="button"
                  aria-pressed={tab === "analytics"}
                  onClick={() => setTab("analytics")}
                >
                  Аналитика
                </button>
              )}
              {data.permissions.includes("staff.manage") && (
                <button
                  type="button"
                  aria-pressed={tab === "staff"}
                  onClick={() => setTab("staff")}
                >
                  Команда
                </button>
              )}
            </div>
          </div>

          {tab === "qr" && (
            <div className="grid-2">
              <form
                className="card stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  void verifyQr();
                }}
              >
                <div className="row">
                  <QrCode size={20} className="accent" />
                  <h3>Проверка QR-проходки гостя</h3>
                </div>
                <label>
                  Код проходки (например TS-A1B2C3D4)
                  <input
                    required
                    placeholder="TS-..."
                    value={qrInput}
                    onChange={(e) => setQrInput(e.target.value)}
                  />
                </label>
                <button type="submit" className="button" disabled={busy}>
                  {busy ? "Проверяем…" : "Подтвердить визит"}
                </button>
                {qrResult && (
                  <div className="notice stack">
                    <div className="row">
                      <Check size={16} />
                      <strong>Визит зафиксирован: {qrResult.shortCode}</strong>
                    </div>
                    <span>
                      Гость: {qrResult.guestName} · {qrResult.eventName}
                    </span>
                  </div>
                )}
              </form>

              <div className="card stack">
                <h3>Последние визиты по QR</h3>
                {data.visits.length ? (
                  data.visits.map((v) => (
                    <div key={v.id} className="history-item tabular">
                      <strong>{v.guestName}</strong> · {v.eventName} ·{" "}
                      {formatRuDate(v.verifiedAt)} {formatRuTime(v.verifiedAt)}
                    </div>
                  ))
                ) : (
                  <p className="muted">Подтверждённых визитов пока нет.</p>
                )}
              </div>
            </div>
          )}

          {tab === "bookings" && (
            <div className="stack">
              <div className="card row">
                <label style={{ minWidth: 160 }}>
                  Альтернативная дата
                  <input
                    type="date"
                    value={altDate}
                    onChange={(e) => setAltDate(e.target.value)}
                  />
                </label>
                <label style={{ minWidth: 130 }}>
                  Время (МСК)
                  <input
                    type="time"
                    value={altTime}
                    onChange={(e) => setAltTime(e.target.value)}
                  />
                </label>
              </div>
              <div className="grid-2">
                {data.bookings.map((b) => (
                  <div key={b.id} className="card stack">
                    <div className="row spread">
                      <strong>
                        {b.guestName} · {b.guestPhone}
                      </strong>
                      <span className="status-text status-info">{b.status}</span>
                    </div>
                    <div className="meta-line tabular">
                      <span>
                        {formatRuDate(b.visitAt)} {formatRuTime(b.visitAt)}
                      </span>
                      <span>·</span>
                      <span>Гостей: {b.guests}</span>
                    </div>
                    {b.comment && <p className="muted">{b.comment}</p>}
                    <div className="row">
                      {b.status === "pending" && (
                        <>
                          <button
                            type="button"
                            className="button button-compact"
                            onClick={() => void handleBooking(b.id, "confirm")}
                          >
                            Подтвердить
                          </button>
                          <button
                            type="button"
                            className="button secondary button-compact"
                            onClick={() =>
                              void handleBooking(b.id, "alternative")
                            }
                          >
                            Предложить время
                          </button>
                          <button
                            type="button"
                            className="button danger button-compact"
                            onClick={() => void handleBooking(b.id, "decline")}
                          >
                            Отклонить
                          </button>
                        </>
                      )}
                      {b.status === "confirmed" && (
                        <>
                          <button
                            type="button"
                            className="button button-compact"
                            onClick={() => void handleBooking(b.id, "complete")}
                          >
                            Гость пришёл
                          </button>
                          <button
                            type="button"
                            className="button secondary button-compact"
                            onClick={() => void handleBooking(b.id, "no_show")}
                          >
                            Неявка
                          </button>
                          <button
                            type="button"
                            className="button danger button-compact"
                            onClick={() =>
                              void handleBooking(b.id, "cancel_venue")
                            }
                          >
                            Отменить
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "events" && (
            <div className="grid-2">
              <form
                className="card stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  void createEvent();
                }}
              >
                <div className="row">
                  <CalendarPlus size={18} className="accent" />
                  <h3>Новое мероприятие</h3>
                </div>
                <label>
                  Название события
                  <input
                    required
                    minLength={2}
                    value={evName}
                    onChange={(e) => setEvName(e.target.value)}
                  />
                </label>
                <div className="grid-2">
                  <label>
                    Категория
                    <select
                      value={evCategory}
                      onChange={(e) => setEvCategory(e.target.value)}
                    >
                      {data.categories.map((c) => (
                        <option key={c.slug} value={c.slug}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Артист / DJ
                    <input
                      value={evArtist}
                      onChange={(e) => setEvArtist(e.target.value)}
                    />
                  </label>
                </div>
                <div className="grid-2">
                  <label>
                    Дата начала (МСК)
                    <input
                      type="date"
                      value={evDate}
                      onChange={(e) => setEvDate(e.target.value)}
                    />
                  </label>
                  <label>
                    Время начала
                    <input
                      type="time"
                      value={evStartTime}
                      onChange={(e) => setEvStartTime(e.target.value)}
                    />
                  </label>
                </div>
                <div className="grid-2">
                  <label>
                    Дата окончания (МСК)
                    <input
                      type="date"
                      value={evEndDate}
                      onChange={(e) => setEvEndDate(e.target.value)}
                    />
                  </label>
                  <label>
                    Время окончания
                    <input
                      type="time"
                      value={evEndTime}
                      onChange={(e) => setEvEndTime(e.target.value)}
                    />
                  </label>
                </div>
                <div className="grid-2">
                  <label>
                    Условия входа
                    <input
                      value={evEntry}
                      onChange={(e) => setEvEntry(e.target.value)}
                    />
                  </label>
                  <label>
                    Билет (₽, 0 если бесплатно)
                    <input
                      type="number"
                      min={0}
                      value={evPrice}
                      onChange={(e) => setEvPrice(Number(e.target.value))}
                    />
                  </label>
                </div>
                <label>
                  Спецпредложения
                  <input
                    value={evOffers}
                    onChange={(e) => setEvOffers(e.target.value)}
                  />
                </label>
                <label>
                  Описание события
                  <textarea
                    required
                    minLength={10}
                    value={evDesc}
                    onChange={(e) => setEvDesc(e.target.value)}
                  />
                </label>
                <PhotoEditor
                  photos={evPhotos}
                  limit={1}
                  onChange={setEvPhotos}
                  busy={busy}
                  onBusy={setBusy}
                />
                <button type="submit" className="button" disabled={busy}>
                  Отправить на модерацию
                </button>
              </form>

              <div className="stack">
                <h3>Афиша вашего заведения</h3>
                {data.events.map((ev) => (
                  <div key={ev.id} className="card stack">
                    <div className="row spread">
                      <strong>{ev.name}</strong>
                      <span className="status-text status-info">
                        {ev.status}
                      </span>
                    </div>
                    <div className="meta-line tabular">
                      <span>{ev.categoryLabel}</span>
                      <span>·</span>
                      <span>
                        {formatRuDate(ev.startsAt)} {formatRuTime(ev.startsAt)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "venue" && vForm && (
            <div className="grid-2">
              <form
                className="card stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveVenue();
                }}
              >
                <div className="row">
                  <Building2 size={18} className="accent" />
                  <h3>Карточка заведения</h3>
                </div>
                <label>
                  Название
                  <input
                    value={vForm.name}
                    onChange={(e) =>
                      setVForm({ ...vForm, name: e.target.value })
                    }
                  />
                </label>
                <div className="grid-2">
                  <label>
                    Формат
                    <input
                      value={vForm.kind}
                      onChange={(e) =>
                        setVForm({ ...vForm, kind: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    Район
                    <select
                      value={vForm.district}
                      onChange={(e) =>
                        setVForm({ ...vForm, district: e.target.value })
                      }
                    >
                      {SOCHI_DISTRICTS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <label>
                  Адрес
                  <input
                    value={vForm.address}
                    onChange={(e) =>
                      setVForm({ ...vForm, address: e.target.value })
                    }
                  />
                </label>
                <label>
                  Телефон
                  <input
                    value={vForm.phone}
                    onChange={(e) =>
                      setVForm({ ...vForm, phone: e.target.value })
                    }
                  />
                </label>
                <label>
                  Условия входа и спецпредложения
                  <input
                    value={vForm.entryInfo}
                    onChange={(e) =>
                      setVForm({ ...vForm, entryInfo: e.target.value })
                    }
                  />
                </label>
                <label>
                  Правила бронирования
                  <input
                    value={vForm.rules}
                    onChange={(e) =>
                      setVForm({ ...vForm, rules: e.target.value })
                    }
                  />
                </label>
                <label>
                  Описание
                  <textarea
                    value={vForm.description}
                    onChange={(e) =>
                      setVForm({ ...vForm, description: e.target.value })
                    }
                  />
                </label>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={vForm.acceptsBookings}
                    onChange={(e) =>
                      setVForm({
                        ...vForm,
                        acceptsBookings: e.target.checked,
                      })
                    }
                  />
                  <span>Принимать бронирования столиков</span>
                </label>
                <button type="submit" className="button" disabled={busy}>
                  Сохранить профиль
                </button>
              </form>

              <div className="stack">
                <div className="card stack">
                  <h3>График работы (МСК)</h3>
                  {hoursDraft.map((h, idx) => (
                    <div key={h.dayOfWeek} className="row spread">
                      <span style={{ minWidth: 32 }}>
                        {DAY_NAMES[h.dayOfWeek]}
                      </span>
                      <input
                        type="time"
                        style={{ width: 120 }}
                        disabled={h.isClosed}
                        value={minutesToTimeStr(h.openMinutes)}
                        onChange={(e) => {
                          const next = [...hoursDraft];
                          next[idx] = {
                            ...h,
                            openMinutes: timeStrToMinutes(e.target.value),
                          };
                          setHoursDraft(next);
                        }}
                      />
                      <input
                        type="time"
                        style={{ width: 120 }}
                        disabled={h.isClosed}
                        value={minutesToTimeStr(h.closeMinutes)}
                        onChange={(e) => {
                          const next = [...hoursDraft];
                          next[idx] = {
                            ...h,
                            closeMinutes: timeStrToMinutes(e.target.value),
                          };
                          setHoursDraft(next);
                        }}
                      />
                      <label className="check" style={{ minHeight: 36 }}>
                        <input
                          type="checkbox"
                          checked={h.isClosed}
                          onChange={(e) => {
                            const next = [...hoursDraft];
                            next[idx] = { ...h, isClosed: e.target.checked };
                            setHoursDraft(next);
                          }}
                        />
                        <span>Вых</span>
                      </label>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="button secondary"
                    onClick={() => void saveHours()}
                  >
                    Сохранить график ({formatMinutesLabel(hoursDraft[0]?.openMinutes ?? 1080)})
                  </button>
                </div>

                <div className="card stack">
                  <h3>Галерея площадки</h3>
                  <div className="row">
                    <input
                      placeholder="URL фото (https://...)"
                      value={mediaUrl}
                      onChange={(e) => setMediaUrl(e.target.value)}
                    />
                    <input
                      placeholder="Подпись"
                      value={mediaCaption}
                      onChange={(e) => setMediaCaption(e.target.value)}
                    />
                    <button
                      type="button"
                      className="button button-compact"
                      disabled={busy || !mediaUrl.trim()}
                      onClick={() => void addMedia()}
                    >
                      Добавить
                    </button>
                  </div>
                  {data.media.length > 0 && (
                    <div className="grid-2">
                      {data.media.map((m) => (
                        <div key={m.id} className="media-frame">
                          <img
                            src={m.url}
                            alt={m.caption || data.venue.name}
                            referrerPolicy="no-referrer"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === "analytics" && (
            <div className="stack">
              <div className="stats-strip">
                <div className="stat-card">
                  <span className="stat tabular">
                    {data.analytics.venueViews + data.analytics.eventViews}
                  </span>
                  <span className="stat-label">Просмотры карточки</span>
                </div>
                <div className="stat-card">
                  <span className="stat tabular">
                    {data.analytics.routes}
                  </span>
                  <span className="stat-label">Построений маршрута</span>
                </div>
                <div className="stat-card">
                  <span className="stat tabular">{data.analytics.calls}</span>
                  <span className="stat-label">Кликов по телефону</span>
                </div>
                <div className="stat-card">
                  <span className="stat tabular">
                    {data.analytics.qrIssued}
                  </span>
                  <span className="stat-label">Выдано QR-кодов</span>
                </div>
                <div className="stat-card">
                  <span className="stat tabular">
                    {data.analytics.visitsConfirmed}
                  </span>
                  <span className="stat-label">Подтверждённых визитов</span>
                </div>
                <div className="stat-card">
                  <span className="stat tabular">
                    {data.analytics.conversionPercent}%
                  </span>
                  <span className="stat-label">Конверсия в визит</span>
                </div>
              </div>

              {data.permissions.includes("subscription.manage") && (
                <div className="card row spread">
                  <div>
                    <div className="row">
                      <Sparkles size={18} className="accent" />
                      <h3>Подписка TuSochi Business</h3>
                    </div>
                    <p className="muted">
                      Тариф PRO (5 000 ₽/мес) поднимает ваше заведение и события в
                      топ выдачи на карте и в афише.
                    </p>
                  </div>
                  <div className="row">
                    <button
                      type="button"
                      className={
                        data.subscription.plan === "free"
                          ? "button"
                          : "button secondary"
                      }
                      onClick={() => void switchSubscription("free")}
                    >
                      Free (0 ₽)
                    </button>
                    <button
                      type="button"
                      className={
                        data.subscription.plan === "pro"
                          ? "button"
                          : "button secondary"
                      }
                      onClick={() => void switchSubscription("pro")}
                    >
                      <BarChart3 size={16} />
                      <span>PRO · 5 000 ₽/мес</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === "staff" && (
            <div className="grid-2">
              <form
                className="card stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  void addEmployee();
                }}
              >
                <div className="row">
                  <Users size={18} className="accent" />
                  <h3>Добавить сотрудника</h3>
                </div>
                <label>
                  Имя
                  <input
                    required
                    value={empName}
                    onChange={(e) => setEmpName(e.target.value)}
                  />
                </label>
                <label>
                  Email Google-аккаунта
                  <input
                    type="email"
                    required
                    value={empEmail}
                    onChange={(e) => setEmpEmail(e.target.value)}
                  />
                </label>
                <label>
                  Роль
                  <select
                    value={empRole}
                    onChange={(e) =>
                      setEmpRole(e.target.value as typeof empRole)
                    }
                  >
                    <option value="partner_staff">
                      Персонал входа (только QR-сканер)
                    </option>
                    <option value="partner_smm">
                      SMM-специалист (афиша и медиа)
                    </option>
                    <option value="partner_manager">
                      Управляющий (все кроме команды и оплаты)
                    </option>
                  </select>
                </label>
                <button type="submit" className="button">
                  Выдать доступ
                </button>
              </form>

              <div className="card stack">
                <h3>Команда заведения</h3>
                {data.employees.map((emp) => (
                  <div key={emp.id} className="row spread">
                    <div>
                      <strong>{emp.name}</strong>
                      <div className="meta-line">
                        <span>{emp.email}</span>
                        <span>·</span>
                        <span>{emp.roleSlug}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="grid-2">
          <div className="card stack">
            <h2>Подключить заведение к TuSochi</h2>
            {noAccessMsg && <p className="notice">{noAccessMsg}</p>}
            <p className="muted">
              Оставьте заявку на подключение бара, клуба или концертной
              площадки. После одобрения администратором ваш Google-аккаунт
              получит доступ к кабинету владельца.
            </p>
            {appSent ? (
              <div className="notice">
                Заявка отправлена! Администратор рассмотрит её в панели
                управления TuSochi.
              </div>
            ) : (
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitApplication();
                }}
              >
                <label>
                  Название заведения
                  <input
                    required
                    value={appVenueName}
                    onChange={(e) => setAppVenueName(e.target.value)}
                  />
                </label>
                <div className="grid-2">
                  <label>
                    Формат
                    <input
                      required
                      value={appKind}
                      onChange={(e) => setAppKind(e.target.value)}
                    />
                  </label>
                  <label>
                    Район Сочи
                    <select
                      value={appDistrict}
                      onChange={(e) => setAppDistrict(e.target.value)}
                    >
                      {SOCHI_DISTRICTS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <label>
                  Адрес
                  <input
                    required
                    value={appAddress}
                    onChange={(e) => setAppAddress(e.target.value)}
                  />
                </label>
                <div className="grid-2">
                  <label>
                    Контактное лицо
                    <input
                      required
                      value={appContactName}
                      onChange={(e) => setAppContactName(e.target.value)}
                    />
                  </label>
                  <label>
                    Телефон
                    <input
                      required
                      value={appPhone}
                      onChange={(e) => setAppPhone(e.target.value)}
                    />
                  </label>
                </div>
                <label>
                  Email для входа в TuSochi Business
                  <input
                    type="email"
                    required
                    value={appEmail}
                    onChange={(e) => setAppEmail(e.target.value)}
                  />
                </label>
                <label>
                  Описание площадки
                  <textarea
                    value={appDesc}
                    onChange={(e) => setAppDesc(e.target.value)}
                  />
                </label>
                <button type="submit" className="button" disabled={busy}>
                  {busy ? "Отправляем…" : "Отправить заявку на подключение"}
                </button>
              </form>
            )}
          </div>

          <div className="card stack">
            <h3>Что даёт TuSochi Business</h3>
            <p className="muted">
              • Приоритетное отображение открытого заведения на карте Сочи в
              режиме «Сейчас» и «Сегодня вечером».
            </p>
            <p className="muted">
              • Привлечение целевых гостей через одноразовые QR-проходки «Я иду» и
              подтверждённую аналитику реальных визитов.
            </p>
            <p className="muted">
              • Разделение ролей для владельца, управляющего, SMM и персонала на
              входе.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
