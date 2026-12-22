"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarCheck, CheckCircle2, RefreshCw } from "lucide-react";
import { authFetch } from "../lib/firebase.ts";
import {
  formatRuDate,
  formatRuTime,
  localMoscowToUtc,
  moscowDateString,
} from "../lib/sochi-time.ts";
import { useAppAuth } from "./AuthProvider.tsx";

type BookingItem = {
  id: number;
  venueId: number;
  eventId: number | null;
  visitAt: string;
  alternativeAt: string | null;
  guests: number;
  status: string;
  history: { status: string; at: string; actor: string; reason: string }[];
};

const BOOKING_STATUS_LABELS: Record<string, string> = {
  pending: "Ожидает ответа заведения",
  confirmed: "Подтверждена заведением",
  alternative_proposed: "Предложено другое время",
  declined: "Отклонена",
  cancelled_by_guest: "Отменена вами",
  cancelled_by_venue: "Отменена заведением",
  completed: "Посещение состоялось",
  no_show: "Неявка",
};

export function BookingRequest({
  venue,
  event,
}: {
  venue: {
    id: number;
    name: string;
    rules: string;
    acceptsBookings: boolean;
    maxGuests: number;
  };
  event?: { id: number; name: string; startsAt: string };
}) {
  const { user, openSignInModal } = useAppAuth();
  const [opened, setOpened] = useState(false);
  const [date, setDate] = useState(() =>
    moscowDateString(
      event && Date.parse(event.startsAt) > Date.now()
        ? new Date(event.startsAt)
        : new Date(Date.now() + 86400000),
    ),
  );
  const [time, setTime] = useState(() =>
    event && Date.parse(event.startsAt) > Date.now()
      ? formatRuTime(event.startsAt)
      : "20:00",
  );
  const [guests, setGuests] = useState(2);
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [comment, setComment] = useState("");
  const [ageOk, setAgeOk] = useState(false);
  const [rulesOk, setRulesOk] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [booking, setBooking] = useState<BookingItem | null>(null);
  const idemKey = useRef("");

  useEffect(() => {
    if (user?.displayName && !guestName) {
      setGuestName(user.displayName);
    }
  }, [user, guestName]);

  function ensureIdempotencyKey() {
    if (!idemKey.current) {
      const bytes = crypto.getRandomValues(new Uint8Array(16));
      idemKey.current = Array.from(bytes, (b) =>
        b.toString(16).padStart(2, "0"),
      ).join("");
    }
  }

  async function submit() {
    setError("");
    if (!user) {
      openSignInModal();
      return;
    }
    setBusy(true);
    try {
      ensureIdempotencyKey();
      const visitAt = localMoscowToUtc(date, time).toISOString();
      const res = await authFetch("/api/bookings", {
        method: "POST",
        headers: { "Idempotency-Key": idemKey.current },
        body: JSON.stringify({
          venueId: venue.id,
          eventId: event?.id,
          visitAt,
          guests,
          guestName: guestName.trim(),
          guestPhone: guestPhone.trim(),
          comment: comment.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Ошибка отправки заявки");
      setBooking(json as BookingItem);
      idemKey.current = "";
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось создать бронь");
    } finally {
      setBusy(false);
    }
  }

  async function refreshStatus() {
    if (!booking) return;
    setBusy(true);
    setError("");
    try {
      const res = await authFetch("/api/me");
      const cab = await res.json();
      if (!res.ok) throw new Error(cab.message || "Ошибка обновления");
      const found = (cab.bookings as BookingItem[]).find(
        (b) => b.id === booking.id,
      );
      if (found) setBooking(found);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка обновления");
    } finally {
      setBusy(false);
    }
  }

  async function performAction(
    action: "cancel_guest" | "accept_alternative",
  ) {
    if (!booking) return;
    setBusy(true);
    setError("");
    try {
      const res = await authFetch(
        `/api/me/bookings/${booking.id}/${action}`,
        {
          method: "POST",
          body: JSON.stringify({}),
        },
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Не удалось обновить бронь");
      setBooking(json as BookingItem);
      setConfirmCancel(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка смены статуса");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card stack">
      <div className="row spread">
        <h3>Бронирование столика</h3>
        <CalendarCheck size={18} className="accent" />
      </div>
      {venue.rules && <p className="muted">{venue.rules}</p>}

      {!venue.acceptsBookings ? (
        <p className="muted">Заведение сейчас не принимает онлайн-брони.</p>
      ) : booking ? (
        <div className="stack">
          <div className="notice row">
            <CheckCircle2 size={16} />
            <strong>
              {BOOKING_STATUS_LABELS[booking.status] ?? booking.status}
            </strong>
          </div>
          <div className="meta-line tabular">
            <span>
              {formatRuDate(booking.visitAt)} · {formatRuTime(booking.visitAt)}{" "}
              (МСК)
            </span>
            <span>·</span>
            <span>Гостей: {booking.guests}</span>
          </div>

          {booking.alternativeAt && (
            <div className="notice">
              Предложено новое время: {formatRuDate(booking.alternativeAt)} в{" "}
              {formatRuTime(booking.alternativeAt)} (МСК)
            </div>
          )}

          <div className="row">
            <button
              type="button"
              className="button secondary button-compact"
              disabled={busy}
              onClick={() => void refreshStatus()}
            >
              <RefreshCw size={15} />
              <span>Обновить статус</span>
            </button>

            {booking.status === "alternative_proposed" && (
              <button
                type="button"
                className="button button-compact"
                disabled={busy}
                onClick={() => void performAction("accept_alternative")}
              >
                Принять новое время
              </button>
            )}
          </div>

          {["pending", "confirmed", "alternative_proposed"].includes(
            booking.status,
          ) &&
            (!confirmCancel ? (
              <div>
                <button
                  type="button"
                  className="button secondary button-compact"
                  disabled={busy}
                  onClick={() => setConfirmCancel(true)}
                >
                  Отменить заявку
                </button>
              </div>
            ) : (
              <div className="row">
                <button
                  type="button"
                  className="button danger button-compact"
                  disabled={busy}
                  onClick={() => void performAction("cancel_guest")}
                >
                  Подтвердить отмену
                </button>
                <button
                  type="button"
                  className="button secondary button-compact"
                  onClick={() => setConfirmCancel(false)}
                >
                  Оставить бронь
                </button>
              </div>
            ))}
        </div>
      ) : !opened ? (
        <button
          type="button"
          className="button"
          onClick={() => {
            ensureIdempotencyKey();
            setOpened(true);
          }}
        >
          Забронировать столик
        </button>
      ) : (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          {!user && (
            <div className="notice stack">
              <span>Для отправки заявки войдите в аккаунт TuSochi.</span>
              <button
                type="button"
                className="button button-compact"
                onClick={openSignInModal}
              >
                Войти в аккаунт
              </button>
            </div>
          )}

          <div className="grid-2">
            <label>
              Дата визита
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <label>
              Время (МСК)
              <input
                type="time"
                required
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </label>
          </div>

          <div className="grid-2">
            <label>
              Имя гостя
              <input
                required
                minLength={2}
                placeholder="Как к вам обращаться"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
              />
            </label>
            <label>
              Телефон
              <input
                required
                minLength={6}
                placeholder="+7 (999) 000-00-00"
                value={guestPhone}
                onChange={(e) => setGuestPhone(e.target.value)}
              />
            </label>
          </div>

          <label>
            Количество гостей (до {venue.maxGuests})
            <input
              type="number"
              min={1}
              max={venue.maxGuests}
              required
              value={guests}
              onChange={(e) => setGuests(Number(e.target.value))}
            />
          </label>

          <label>
            Пожелания к столику
            <input
              placeholder="Терраса, ближе к сцене, день рождения…"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
          </label>

          <label className="check">
            <input
              type="checkbox"
              checked={ageOk}
              onChange={(e) => setAgeOk(e.target.checked)}
            />
            <span>Подтверждаю, что мне исполнилось 18 лет</span>
          </label>

          <label className="check">
            <input
              type="checkbox"
              checked={rulesOk}
              onChange={(e) => setRulesOk(e.target.checked)}
            />
            <span>Принимаю правила посещения и бронирования заведения</span>
          </label>

          {(!ageOk || !rulesOk) && (
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>
              Отметьте оба подтверждения выше, чтобы отправить заявку.
            </p>
          )}

          <div className="row">
            <button
              type="submit"
              className="button"
              disabled={busy || !ageOk || !rulesOk}
            >
              {busy ? "Отправляем заявку…" : "Отправить заявку"}
            </button>
            <button
              type="button"
              className="button secondary"
              onClick={() => setOpened(false)}
            >
              Свернуть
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
