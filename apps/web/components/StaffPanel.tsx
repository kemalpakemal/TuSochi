"use client";
import { PhotoEditor } from "./PhotoEditor";
import Link from "next/link";
import { Artwork } from "./Artwork";
import { useEffect, useState } from "react";
import {
  categories,
  districts,
  publicationLabels,
  statusLabels,
  timeLabel,
  dateLabel,
  moscowDate,
  localDateTime,
  type Venue,
  type Event,
  type Booking,
  type PublicationStatus,
} from "@tusochi/shared";
type PartnerData = {
  venue: Venue;
  events: Event[];
  bookings: Booking[];
  stats: { requests: number; confirmed: number };
};
type AdminData = {
  venues: Venue[];
  events: Event[];
  audit: {
    id: string;
    actor: string;
    action: string;
    target: string;
    reason: string;
    at: string;
  }[];
  stats: { venues: number; events: number; bookings: number; pending: number };
};
const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
export function StaffPanel({
  role,
  eventsOnly = false,
}: {
  role: "partner" | "admin";
  eventsOnly?: boolean;
}) {
  const [secret, setSecret] = useState(""),
    [token, setToken] = useState(""),
    [data, setData] = useState<PartnerData | AdminData>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [reason, setReason] = useState("Демо: ответ сотрудника"),
    [alternative, setAlternative] = useState(
      `${moscowDate(new Date(Date.now() + 86400000))}T21:00`,
    ),
    [notice, setNotice] = useState(""),
    [edit, setEdit] = useState<Venue | Event>(),
    [create, setCreate] = useState(false);
  const [todayOnly, setTodayOnly] = useState(false);
  const today = moscowDate();
  const partner = data && "venue" in data ? data : undefined,
    admin = data && "venues" in data ? data : undefined;
  const shownEvents =
    partner?.events.filter(
      (event) =>
        !todayOnly ||
        (moscowDate(new Date(event.startsAt)) <= today &&
          Date.parse(event.endsAt) > Date.parse(localDateTime(today, "00:00"))),
    ) ?? [];
  async function request<T>(
    path: string,
    method = "GET",
    body?: unknown,
    auth = token,
  ): Promise<T> {
    const r = await fetch(`${API}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${auth}`,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
    const result = await r.json();
    if (!r.ok) {
      if (r.status === 401) {
        sessionStorage.removeItem(`${role}-token`);
        setToken("");
      }
      throw new Error(result.message);
    }
    return result;
  }
  async function refresh(auth = token) {
    setBusy(true);
    setError("");
    try {
      setData(await request(`/${role}`, "GET", undefined, auth));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    const saved = sessionStorage.getItem(`${role}-token`);
    if (saved) {
      setToken(saved);
      void refresh(saved);
    }
  }, [role]);
  async function login() {
    setBusy(true);
    setError("");
    try {
      const s = await request<{ token: string }>(
        "/auth/staff",
        "POST",
        { role, secret },
        "",
      );
      setToken(s.token);
      sessionStorage.setItem(`${role}-token`, s.token);
      setSecret("");
      await refresh(s.token);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function mutate(path: string, body: unknown, method = "POST") {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request(path, method, body);
      setNotice(
        eventsOnly
          ? "Мероприятие отправлено на модерацию"
          : "Изменения сохранены",
      );
      setEdit(undefined);
      setCreate(false);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function newEvent() {
    if (!partner) return;
    setCreate(true);
    setEdit({
      id: "",
      slug: "",
      venueId: partner.venue.id,
      name: "",
      description: "",
      category: "dj",
      artist: "Демо DJ",
      startsAt: localDateTime(moscowDate(), "20:00"),
      endsAt: localDateTime(
        moscowDate(new Date(Date.now() + 86400000)),
        "02:00",
      ),
      ageLabel: "18+",
      entryInfo: "Демо: вход свободный",
      status: "draft",
      is_demo: true,
      contentConsent: false,
      artwork: 0,
    });
  }
  function moderation(item: Venue | Event, kind: "venues" | "events") {
    const actions: Partial<Record<PublicationStatus, PublicationStatus[]>> = {
      pending_review: ["approved", "changes_requested", "rejected"],
      approved: ["hidden", "expired"],
      hidden: ["approved"],
      changes_requested: ["pending_review"],
      rejected: ["pending_review"],
      expired: ["pending_review"],
      draft: ["pending_review"],
    };
    return (
      <div className="card stack" key={item.id}>
        <div>
          {item.photos?.map((photo, i) => (
            <Artwork key={i} photo={photo} />
          ))}
          <span className="label">{publicationLabels[item.status]}</span>
          <h3>{item.name}</h3>
          <p className="muted">{item.description}</p>
          <small>
            Согласие на публикацию:{" "}
            {item.contentConsent ? "получено" : "не получено"}
          </small>
        </div>
        <div className="row">
          {actions[item.status]?.map((status) => (
            <button
              key={status}
              className="secondary"
              disabled={busy}
              onClick={() =>
                void mutate(`/admin/${kind}/${item.id}/moderate`, {
                  status,
                  reason,
                })
              }
            >
              {publicationLabels[status]}
            </button>
          ))}
        </div>
      </div>
    );
  }
  if (!token)
    return (
      <div className="login card stack">
        {eventsOnly && <Artwork index={0} />}
        <h1 style={{ fontSize: 36 }}>
          {eventsOnly
            ? "Добавить мероприятие"
            : role === "partner"
              ? "Панель заведения"
              : "Админ-панель"}
        </h1>
        {eventsOnly && (
          <p>
            Войдите от имени заведения, заполните карточку и отправьте её на
            проверку. После одобрения событие появится в афише.
          </p>
        )}
        <p className="muted">
          Вставьте локальный ключ{" "}
          {role === "partner" ? "партнёра" : "администратора"} из терминала API.
          Вход действует 8 часов.
        </p>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            void login();
          }}
        >
          <label>
            Ключ доступа
            <input
              type="password"
              autoComplete="off"
              required
              minLength={16}
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
            />
          </label>
          <button disabled={busy}>{busy ? "Входим…" : "Войти"}</button>
        </form>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </div>
    );
  return (
    <div className="stack">
      <div className="row spread">
        <div>
          {partner && (
            <p className="muted">
              {partner.venue.name} · {partner.venue.kind}
            </p>
          )}
          <h1 style={{ fontSize: 42 }}>
            {role === "admin" ? "Админ-панель" : "Панель заведения"}
          </h1>
        </div>
        <div className="row">
          <button
            disabled={busy}
            className="secondary"
            onClick={() => void refresh()}
          >
            Обновить
          </button>
          <button
            className="secondary"
            onClick={() => {
              sessionStorage.removeItem(`${role}-token`);
              setToken("");
              setData(undefined);
              setEdit(undefined);
              setCreate(false);
              setNotice("");
              setError("");
            }}
          >
            Выйти
          </button>
        </div>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      {!data ? (
        <p>Загружаем данные…</p>
      ) : (
        <>
          {partner && (
            <nav aria-label="Разделы заведения" className="partner-nav">
              <Link
                aria-current={eventsOnly ? "page" : undefined}
                href="/partner/events"
              >
                Мероприятия
              </Link>
              <Link
                aria-current={!eventsOnly ? "page" : undefined}
                href="/partner"
              >
                Брони и профиль
              </Link>
            </nav>
          )}
          {!eventsOnly && (
            <>
              <div className="staff-stats">
                {Object.entries(data.stats).map(([key, value]) => (
                  <div className="card" key={key}>
                    <div className="stat">{value}</div>
                    <span className="muted">
                      {
                        (
                          {
                            requests: "Заявок",
                            confirmed: "Подтверждено",
                            venues: "Заведений",
                            events: "Событий",
                            bookings: "Заявок",
                            pending: "Ожидают ответа",
                          } as Record<string, string>
                        )[key]
                      }
                    </span>
                  </div>
                ))}
              </div>
              <div className="split">
                <label>
                  Причина ответа / модерации
                  <input
                    value={reason}
                    maxLength={300}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
                {partner && (
                  <label>
                    Альтернативное время (МСК)
                    <input
                      type="datetime-local"
                      value={alternative}
                      onChange={(e) => setAlternative(e.target.value)}
                    />
                  </label>
                )}
              </div>
              {partner && (
                <>
                  <h2>Входящие заявки</h2>
                  {!partner.bookings.length && (
                    <div className="card muted">
                      Новых заявок нет. Отправьте тестовую заявку в «Демо ·
                      Пульс» из приложения.
                    </div>
                  )}
                  <div className="grid">
                    {partner.bookings.map((b) => (
                      <div
                        className="card stack"
                        key={b.id}
                        data-testid={`booking-${b.id}`}
                      >
                        <small className="muted">
                          Заявка #{b.id.slice(0, 8)}
                        </small>
                        <span className="label">{statusLabels[b.status]}</span>
                        <h3>
                          {dateLabel(b.visitAt)} · {timeLabel(b.visitAt)}
                        </h3>
                        <p className="muted">
                          {b.guests} гостей · {b.name}
                          <br />
                          {b.phone}
                          <br />
                          {b.comment}
                        </p>
                        <div className="row">
                          {b.status === "pending" && (
                            <>
                              <button
                                disabled={busy}
                                onClick={() =>
                                  void mutate(
                                    `/partner/bookings/${b.id}/confirm`,
                                    {
                                      reason,
                                    },
                                  )
                                }
                              >
                                Подтвердить
                              </button>
                              <button
                                disabled={busy}
                                className="secondary"
                                onClick={() =>
                                  void mutate(
                                    `/partner/bookings/${b.id}/alternative`,
                                    {
                                      reason,
                                      alternativeAt: localDateTime(
                                        alternative.slice(0, 10),
                                        alternative.slice(11, 16),
                                      ),
                                    },
                                  )
                                }
                              >
                                Другое время
                              </button>
                            </>
                          )}
                          {["pending", "alternative_proposed"].includes(
                            b.status,
                          ) && (
                            <button
                              disabled={busy}
                              className="secondary"
                              onClick={() =>
                                void mutate(
                                  `/partner/bookings/${b.id}/decline`,
                                  {
                                    reason,
                                  },
                                )
                              }
                            >
                              Отклонить
                            </button>
                          )}
                          {b.status === "confirmed" && (
                            <>
                              <button
                                disabled={busy}
                                className="secondary"
                                onClick={() =>
                                  void mutate(
                                    `/partner/bookings/${b.id}/cancel`,
                                    {
                                      reason,
                                    },
                                  )
                                }
                              >
                                Отменить
                              </button>
                              {Date.parse(b.visitAt) < Date.now() && (
                                <>
                                  <button
                                    disabled={busy}
                                    className="secondary"
                                    onClick={() =>
                                      void mutate(
                                        `/partner/bookings/${b.id}/complete`,
                                        { reason },
                                      )
                                    }
                                  >
                                    Посещение состоялось
                                  </button>
                                  <button
                                    disabled={busy}
                                    className="secondary"
                                    onClick={() =>
                                      void mutate(
                                        `/partner/bookings/${b.id}/no_show`,
                                        { reason },
                                      )
                                    }
                                  >
                                    Неявка
                                  </button>
                                </>
                              )}
                            </>
                          )}
                        </div>
                        <details>
                          <summary>История заявки</summary>
                          {b.history.map((h, i) => (
                            <div className="history" key={i}>
                              {statusLabels[h.status]} · {timeLabel(h.at)}
                              <br />
                              {h.reason}
                            </div>
                          ))}
                        </details>
                      </div>
                    ))}
                  </div>
                  <section className="section stack">
                    <div className="row spread">
                      <h2>Профиль заведения</h2>
                      <button
                        className="secondary"
                        onClick={() => {
                          setCreate(false);
                          setEdit(partner.venue);
                        }}
                      >
                        Редактировать профиль
                      </button>
                    </div>
                    <div className="card">
                      <Artwork index={5} photo={partner.venue.photos?.[0]} />
                      <h3>{partner.venue.name}</h3>
                      <span>{partner.venue.kind}</span>
                      <p className="muted">{partner.venue.description}</p>
                      <span className="badge">
                        {publicationLabels[partner.venue.status]}
                      </span>
                    </div>
                  </section>
                </>
              )}
            </>
          )}
          {eventsOnly && partner && !edit && (
            <section className="stack">
              {" "}
              <div className="row spread">
                <h2>Мои мероприятия</h2>
                <button onClick={newEvent}>Добавить мероприятие</button>
              </div>
              <div className="row">
                <button
                  className="secondary"
                  aria-pressed={!todayOnly}
                  onClick={() => setTodayOnly(false)}
                >
                  Все мероприятия
                </button>
                <button
                  className="secondary"
                  aria-pressed={todayOnly}
                  onClick={() => setTodayOnly(true)}
                >
                  Сегодня
                </button>
              </div>
              {!shownEvents.length && (
                <p>В выбранном периоде пока нет мероприятий.</p>
              )}
              <div className="grid">
                {shownEvents.map((e) => (
                  <div key={e.id} className="card stack staff-event">
                    <Artwork index={e.artwork} photo={e.photos?.[0]} />
                    <span className="label">{publicationLabels[e.status]}</span>
                    <h3>{e.name}</h3>
                    <p className="muted">
                      {dateLabel(e.startsAt)} {timeLabel(e.startsAt)}
                    </p>
                    <button
                      className="secondary"
                      onClick={() => {
                        setCreate(false);
                        setEdit(e);
                      }}
                    >
                      Редактировать
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
          {edit && (
            <Editor
              key={edit.id || "new"}
              item={edit}
              busy={busy}
              onCancel={() => setEdit(undefined)}
              onSave={(item) => {
                const isVenue = "hours" in item;
                void mutate(
                  isVenue
                    ? create
                      ? "/admin/venues"
                      : `/partner/venues/${item.id}`
                    : create
                      ? "/partner/events"
                      : `/partner/events/${item.id}`,
                  item,
                  create ? "POST" : "PATCH",
                );
              }}
            />
          )}
          {admin && (
            <>
              <div className="row spread">
                <h2>Заведения и допуск</h2>
                <button
                  onClick={() => {
                    setCreate(true);
                    setEdit({
                      ...admin.venues[0],
                      id: "",
                      name: "Демо · Новый партнёр",
                      description: "Новая демо-площадка",
                      status: "draft",
                      contentConsent: false,
                    });
                  }}
                >
                  Добавить демо-партнёра
                </button>
              </div>
              <div className="grid">
                {admin.venues.map((v) => moderation(v, "venues"))}
              </div>
              <h2>Модерация событий</h2>
              <div className="grid">
                {admin.events.map((e) => moderation(e, "events"))}
              </div>
              <h2>Журнал действий</h2>
              {!admin.audit.length && (
                <p className="muted">Пока нет изменений.</p>
              )}
              {admin.audit.map((a) => (
                <div key={a.id} className="card">
                  <strong>{a.action}</strong>
                  <p className="muted">
                    {dateLabel(a.at)} {timeLabel(a.at)} · {a.actor}
                    <br />
                    {a.reason}
                  </p>
                  <small className="muted">Объект: {a.target}</small>
                </div>
              ))}
            </>
          )}
        </>
      )}
    </div>
  );
}
function Editor({
  item,
  busy,
  onSave,
  onCancel,
}: {
  item: Venue | Event;
  busy: boolean;
  onSave: (item: Venue | Event) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(item);
  const [preparing, setPreparing] = useState(false);
  const patch = (data: Partial<Venue & Event>) =>
    setDraft((prev) => ({ ...prev, ...data }));
  return (
    <form
      className="card stack"
      onSubmit={(e) => {
        e.preventDefault();
        const name = draft.name.trim();
        if (!name || preparing) return;
        onSave({
          ...draft,
          name: name.startsWith("Демо") ? name : "Демо · " + name,
        });
      }}
    >
      <h2>
        {"hours" in draft
          ? "Карточка заведения"
          : draft.id
            ? "Редактировать мероприятие"
            : "Новое мероприятие"}
      </h2>
      <p className="muted">
        После сохранения карточка отправится на проверку и временно исчезнет из
        публичного каталога.
      </p>
      <PhotoEditor
        photos={draft.photos ?? []}
        limit={"hours" in draft ? 1 : 4}
        busy={busy || preparing}
        onBusy={setPreparing}
        onChange={(photos) => patch({ photos })}
      />
      {"hours" in draft && (
        <label>
          Тип заведения
          <input
            required
            maxLength={80}
            placeholder="Например, джаз-клуб"
            value={draft.kind}
            onChange={(e) => patch({ kind: e.target.value })}
          />
        </label>
      )}
      <label>
        Название
        <input
          required
          placeholder="Название мероприятия или заведения"
          pattern=".*\S.*"
          value={draft.name}
          onChange={(e) => patch({ name: e.target.value })}
        />
      </label>
      <label>
        Описание
        <textarea
          required
          value={draft.description}
          onChange={(e) => patch({ description: e.target.value })}
        />
      </label>
      {"hours" in draft ? (
        <>
          <label>
            Адрес
            <input
              required
              value={draft.address}
              onChange={(e) => patch({ address: e.target.value })}
            />
          </label>
          <label>
            Район
            <select
              value={draft.district}
              onChange={(e) => patch({ district: e.target.value })}
            >
              {districts.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
          <label>
            Максимум гостей
            <input
              type="number"
              min={1}
              max={12}
              required
              value={draft.maxGuests}
              onChange={(e) => patch({ maxGuests: Number(e.target.value) })}
            />
          </label>
          <label>
            Правила
            <textarea
              required
              value={draft.rules}
              onChange={(e) => patch({ rules: e.target.value })}
            />
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={draft.acceptsBookings}
              onChange={(e) => patch({ acceptsBookings: e.target.checked })}
            />
            Принимает заявки
          </label>
          <p className="muted">
            Часы работы демо-площадки: ежедневно 16:00–04:00.
          </p>
        </>
      ) : (
        <>
          <label>
            Категория
            <select
              value={draft.category}
              onChange={(e) => patch({ category: e.target.value })}
            >
              {categories.map((c) => (
                <option value={c.id} key={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Артист
            <input
              value={draft.artist}
              onChange={(e) => patch({ artist: e.target.value })}
            />
          </label>
          {(["startsAt", "endsAt"] as const).map((k) => (
            <label key={k}>
              {k === "startsAt" ? "Начало" : "Окончание"} (МСК)
              <input
                type="datetime-local"
                required
                value={`${moscowDate(new Date(draft[k]))}T${timeLabel(draft[k])}`}
                onChange={(e) => {
                  if (e.target.value)
                    patch({
                      [k]: localDateTime(
                        e.target.value.slice(0, 10),
                        e.target.value.slice(11, 16),
                      ),
                    });
                }}
              />
            </label>
          ))}
          <label>
            Условия входа
            <input
              value={draft.entryInfo}
              onChange={(e) => patch({ entryInfo: e.target.value })}
            />
          </label>
        </>
      )}
      <label className="check">
        <input
          type="checkbox"
          checked={draft.contentConsent}
          onChange={(e) => patch({ contentConsent: e.target.checked })}
        />
        Есть согласие на публикацию демо-контента
      </label>
      <div className="row">
        <button disabled={busy || preparing}>Отправить на модерацию</button>
        <button type="button" className="secondary" onClick={onCancel}>
          Закрыть редактор
        </button>
      </div>
    </form>
  );
}
