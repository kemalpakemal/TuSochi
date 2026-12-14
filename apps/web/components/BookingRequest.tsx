"use client";
import { useRef, useState } from "react";
import {
  DEMO_NAME,
  DEMO_PHONE,
  localDateTime,
  moscowDate,
  timeLabel,
  statusLabels,
  type Venue,
  type Event,
  type Booking,
} from "@tusochi/shared";
const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
export function BookingRequest({
  venue,
  event,
}: {
  venue: Venue;
  event?: Event;
}) {
  const [opened, setOpened] = useState(false),
    [date, setDate] = useState(
      moscowDate(
        event && Date.parse(event.startsAt) > Date.now()
          ? new Date(event.startsAt)
          : new Date(Date.now() + 86400000),
      ),
    ),
    [time, setTime] = useState(
      event && Date.parse(event.startsAt) > Date.now()
        ? timeLabel(event.startsAt)
        : "20:00",
    ),
    [guests, setGuests] = useState(2),
    [age, setAge] = useState(false),
    [rules, setRules] = useState(false),
    [privacy, setPrivacy] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [booking, setBooking] = useState<Booking>(),
    [token, setToken] = useState("");
  const key = useRef("");
  async function call(
    path: string,
    method = "GET",
    body?: unknown,
    session?: string,
  ) {
    const r = await fetch(`${API}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(session ? { Authorization: `Bearer ${session}` } : {}),
        ...(path === "/bookings" ? { "Idempotency-Key": key.current } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data.message);
    return data;
  }
  async function submit() {
    setBusy(true);
    setError("");
    try {
      let session = token || sessionStorage.getItem("web-guest");
      if (!session) {
        session = (await call("/auth/guest", "POST")).token;
        sessionStorage.setItem("web-guest", session!);
      }
      setToken(session!);
      setBooking(
        await call(
          "/bookings",
          "POST",
          {
            venueId: venue.id,
            eventId: event?.id,
            visitAt: localDateTime(date, time),
            guests,
            name: DEMO_NAME,
            phone: DEMO_PHONE,
            ageConfirmed: true,
            rulesAccepted: true,
            privacyAccepted: true,
            comment: "",
          },
          session!,
        ),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function update(action?: string) {
    if (!booking) return;
    setBusy(true);
    setError("");
    try {
      if (action)
        setBooking(
          await call(`/me/bookings/${booking.id}/${action}`, "POST", {}, token),
        );
      else {
        const list: Booking[] = await call(
          "/me/bookings",
          "GET",
          undefined,
          token,
        );
        setBooking(list.find((b) => b.id === booking.id));
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="card stack">
      <h3>Столик на вечер</h3>
      <p className="muted">{venue.rules}</p>
      {!venue.acceptsBookings ? (
        <p>Заявки временно не принимаются</p>
      ) : booking ? (
        <>
          <strong className="success">{statusLabels[booking.status]}</strong>
          <p>Ответ сотрудника появится здесь после обновления.</p>
          <button disabled={busy} onClick={() => void update()}>
            Обновить статус
          </button>
          {booking.alternativeAt && (
            <p>
              Предложено: {moscowDate(new Date(booking.alternativeAt))}{" "}
              {timeLabel(booking.alternativeAt)}
            </p>
          )}
          {booking.status === "alternative_proposed" && (
            <button
              disabled={busy}
              onClick={() => void update("accept_alternative")}
            >
              Согласиться на новое время
            </button>
          )}
          {["pending", "confirmed", "alternative_proposed"].includes(
            booking.status,
          ) && (
            <button
              className="secondary"
              disabled={busy}
              onClick={() => {
                if (window.confirm("Отменить заявку?"))
                  void update("cancel_guest");
              }}
            >
              Отменить заявку
            </button>
          )}
        </>
      ) : !opened ? (
        <button
          onClick={() => {
            key.current = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
              byte.toString(16).padStart(2, "0"),
            ).join("");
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
          <label>
            Дата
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
          <label>
            Гостей
            <input
              type="number"
              min={1}
              max={venue.maxGuests}
              required
              value={guests}
              onChange={(e) => setGuests(Number(e.target.value))}
            />
          </label>
          <p className="muted">
            Тестовые данные: {DEMO_NAME}, {DEMO_PHONE}.
          </p>
          <p className="muted">
            Демо-политика: вымышленные контакты передаются заведению для ответа.
            Реальные данные в этой сборке не используются.
          </p>
          <label className="check">
            <input
              type="checkbox"
              checked={age}
              onChange={(e) => setAge(e.target.checked)}
            />
            Мне уже есть 18 лет
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={rules}
              onChange={(e) => setRules(e.target.checked)}
            />
            Принимаю правила бронирования
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={privacy}
              onChange={(e) => setPrivacy(e.target.checked)}
            />
            Принимаю демо-политику
          </label>
          <button disabled={busy || !age || !rules || !privacy}>
            {busy ? "Отправляем…" : "Отправить заявку"}
          </button>
          <small className="muted">
            Подтверждение — только после ответа сотрудника.
          </small>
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
