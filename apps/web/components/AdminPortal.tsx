"use client";

import { useCallback, useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { authFetch } from "../lib/firebase.ts";
import { formatRuDate, formatRuTime } from "../lib/sochi-time.ts";
import { useAppAuth } from "./AuthProvider.tsx";

type AdminData = {
  stats: {
    users: number;
    partners: number;
    venues: number;
    events: number;
    pendingApplications: number;
    pendingModeration: number;
    openComplaints: number;
    qrIssued: number;
    visitsConfirmed: number;
    bookingsTotal: number;
    proSubscriptions: number;
  };
  venues: {
    id: number;
    name: string;
    district: string;
    status: string;
    partnerId: number;
  }[];
  events: {
    id: number;
    name: string;
    venueName: string;
    categoryLabel: string;
    status: string;
    startsAt: string;
  }[];
  applications: {
    id: number;
    venueName: string;
    kind: string;
    district: string;
    address: string;
    contactName: string;
    contactEmail: string;
    contactPhone: string;
    status: string;
  }[];
  complaints: {
    id: number;
    entityType: string;
    entityId: number;
    reason: string;
    details: string;
    status: string;
  }[];
  categories: {
    id: number;
    slug: string;
    label: string;
    stage: number;
    isActive: boolean;
  }[];
  cities: {
    id: number;
    slug: string;
    name: string;
    isActive: boolean;
  }[];
  ads: {
    id: number;
    title: string;
    slot: string;
    priority: number;
    isActive: boolean;
  }[];
  users: {
    id: number;
    email: string;
    displayName: string;
    isBlocked: boolean;
  }[];
  partners: {
    id: number;
    name: string;
    contactEmail: string;
    status: string;
  }[];
  visits: {
    id: number;
    venueName: string;
    guestEmail: string;
    verifiedAt: string;
  }[];
  auditLogs: {
    id: number;
    actorEmail: string;
    action: string;
    targetType: string;
    reason: string;
    createdAt: string;
  }[];
};

type AdminTab = "moderation" | "platform" | "comms" | "logs";

export function AdminPortal() {
  const { user, ready, openSignInModal, signingIn } = useAppAuth();
  const [tab, setTab] = useState<AdminTab>("moderation");
  const [data, setData] = useState<AdminData | null>(null);
  const [canClaim, setCanClaim] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Forms
  const [citySlug, setCitySlug] = useState("");
  const [cityName, setCityName] = useState("");
  const [cityLat, setCityLat] = useState(45.03547);
  const [cityLng, setCityLng] = useState(38.975313);

  const [adTitle, setAdTitle] = useState("");
  const [adSlot, setAdSlot] = useState<"hero" | "catalog_top" | "map_spotlight">(
    "catalog_top",
  );

  const [pushTitle, setPushTitle] = useState("");
  const [pushBody, setPushBody] = useState("");

  const [assignVenueId, setAssignVenueId] = useState<number>(0);
  const [assignEmail, setAssignEmail] = useState("");
  const [assignName, setAssignName] = useState("");
  const [assignRole, setAssignRole] = useState<
    "partner_owner" | "partner_manager" | "partner_smm" | "partner_staff"
  >("partner_owner");

  const loadAdmin = useCallback(async () => {
    if (!user) return;
    setError("");
    try {
      const res = await authFetch("/api/admin");
      if (res.status === 403) {
        const meRes = await authFetch("/api/me");
        if (meRes.ok) {
          const meJson = await meRes.json();
          setCanClaim(!!meJson.canClaimInitialAdmin);
        }
        setError("Недостаточно прав администратора для этого аккаунта.");
        return;
      }
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Ошибка загрузки админки");
      const adminData = json as AdminData;
      setData(adminData);
      if (adminData.venues[0]) {
        setAssignVenueId((prev) => prev || adminData.venues[0].id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка сети");
    }
  }, [user]);

  useEffect(() => {
    if (ready && user) void loadAdmin();
  }, [ready, user, loadAdmin]);

  async function runAdminAction(
    fn: () => Promise<Response>,
    successMsg: string,
    onSuccess?: () => void,
  ) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fn();
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof json.message === "string"
            ? json.message
            : "Не удалось выполнить действие",
        );
      }
      onSuccess?.();
      setNotice(successMsg);
      await loadAdmin();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка выполнения операции");
    } finally {
      setBusy(false);
    }
  }

  async function claimInitialAdmin() {
    await runAdminAction(
      () => authFetch("/api/auth/claim-admin", { method: "POST" }),
      "Права главного администратора активированы.",
      () => setCanClaim(false),
    );
  }

  async function reviewApp(id: number, status: "approved" | "rejected") {
    await runAdminAction(
      () =>
        authFetch(`/api/admin/applications/${id}/review`, {
          method: "POST",
          body: JSON.stringify({ status, reviewNote: `Решение: ${status}` }),
        }),
      status === "approved"
        ? "Заявка одобрена: созданы партнёр, площадка, график и владелец."
        : "Заявка отклонена.",
    );
  }

  async function moderate(
    kind: "venues" | "events",
    id: number,
    status: "approved" | "changes_requested" | "rejected" | "hidden",
  ) {
    await runAdminAction(
      () =>
        authFetch("/api/admin/moderate", {
          method: "POST",
          body: JSON.stringify({
            kind,
            id,
            status,
            reason: `Модерация: ${status}`,
          }),
        }),
      "Статус объекта обновлён.",
    );
  }

  async function toggleCategory(id: number, isActive: boolean) {
    await runAdminAction(
      () =>
        authFetch(`/api/admin/categories/${id}`, {
          method: "PATCH",
          body: JSON.stringify({ isActive }),
        }),
      "Категория обновлена.",
    );
  }

  async function toggleCity(id: number, isActive: boolean) {
    await runAdminAction(
      () =>
        authFetch(`/api/admin/cities/${id}`, {
          method: "PATCH",
          body: JSON.stringify({ isActive }),
        }),
      "Статус города обновлён.",
    );
  }

  async function addCity() {
    await runAdminAction(
      () =>
        authFetch("/api/admin/cities", {
          method: "POST",
          body: JSON.stringify({
            slug: citySlug,
            name: cityName,
            centerLat: Number(cityLat),
            centerLng: Number(cityLng),
            isActive: true,
          }),
        }),
      "Город добавлен в платформу.",
      () => {
        setCitySlug("");
        setCityName("");
      },
    );
  }

  async function setPartnerStatus(
    id: number,
    status: "active" | "suspended" | "blocked",
  ) {
    await runAdminAction(
      () =>
        authFetch(`/api/admin/partners/${id}/status`, {
          method: "PATCH",
          body: JSON.stringify({ status }),
        }),
      "Статус партнёра обновлён.",
    );
  }

  async function toggleUserBlock(id: number, isBlocked: boolean) {
    await runAdminAction(
      () =>
        authFetch(`/api/admin/users/${id}/block`, {
          method: "PATCH",
          body: JSON.stringify({ isBlocked }),
        }),
      isBlocked ? "Пользователь заблокирован." : "Пользователь разблокирован.",
    );
  }

  async function resolveComplaint(
    id: number,
    status: "resolved" | "dismissed",
  ) {
    await runAdminAction(
      () =>
        authFetch(`/api/admin/complaints/${id}/resolve`, {
          method: "POST",
          body: JSON.stringify({ status, resolutionNote: "Обработано модератором" }),
        }),
      "Жалоба обработана.",
    );
  }

  async function createAd() {
    await runAdminAction(
      () =>
        authFetch("/api/admin/ads", {
          method: "POST",
          body: JSON.stringify({ title: adTitle, slot: adSlot, priority: 10 }),
        }),
      "Промо-размещение создано.",
      () => setAdTitle(""),
    );
  }

  async function sendPush() {
    await runAdminAction(
      () =>
        authFetch("/api/admin/push", {
          method: "POST",
          body: JSON.stringify({
            title: pushTitle,
            body: pushBody,
            targetRole: "all",
          }),
        }),
      "Уведомление отправлено пользователям.",
      () => {
        setPushTitle("");
        setPushBody("");
      },
    );
  }

  async function assignEmployee() {
    await runAdminAction(
      () =>
        authFetch("/api/admin/assign-employee", {
          method: "POST",
          body: JSON.stringify({
            venueId: Number(assignVenueId),
            email: assignEmail,
            name: assignName,
            roleSlug: assignRole,
          }),
        }),
      "Сотрудник привязан к заведению.",
      () => {
        setAssignEmail("");
        setAssignName("");
      },
    );
  }

  if (!ready) return <p className="muted">Проверка авторизации…</p>;

  if (!user) {
    return (
      <div className="card stack" style={{ maxWidth: 520 }}>
        <h1>Административная панель TuSochi</h1>
        <p className="muted">
          Войдите через аккаунт администратора для модерации заведений,
          заявок партнёров и аналитики платформы.
        </p>
        <button
          type="button"
          className="button"
          disabled={signingIn || busy}
          onClick={openSignInModal}
        >
          {signingIn ? "Вход…" : "Войти в аккаунт"}
        </button>
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="row spread">
        <div>
          <h1>Управление платформой TuSochi</h1>
          <p className="muted">
            Модерация заведений и событий, подключение городов, аналитика визитов
            и журнал аудита.
          </p>
        </div>

        {data && (
          <div className="segmented">
            <button
              type="button"
              aria-pressed={tab === "moderation"}
              onClick={() => setTab("moderation")}
            >
              Модерация и заявки
            </button>
            <button
              type="button"
              aria-pressed={tab === "platform"}
              onClick={() => setTab("platform")}
            >
              Города, категории, роли
            </button>
            <button
              type="button"
              aria-pressed={tab === "comms"}
              onClick={() => setTab("comms")}
            >
              Реклама, Push, жалобы
            </button>
            <button
              type="button"
              aria-pressed={tab === "logs"}
              onClick={() => setTab("logs")}
            >
              Визиты и аудит
            </button>
          </div>
        )}
      </div>

      {canClaim && (
        <div className="notice row spread">
          <span>
            Администратор ещё не назначен. Вы можете активировать права первого
            администратора.
          </span>
          <button
            type="button"
            className="button button-compact"
            onClick={() => void claimInitialAdmin()}
          >
            <ShieldCheck size={16} />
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

      {data && (
        <>
          <div className="stats-strip">
            <div className="stat-card">
              <span className="stat tabular">{data.stats.venues}</span>
              <span className="stat-label">Заведений</span>
            </div>
            <div className="stat-card">
              <span className="stat tabular">{data.stats.events}</span>
              <span className="stat-label">Событий</span>
            </div>
            <div className="stat-card">
              <span className="stat tabular">
                {data.stats.pendingApplications}
              </span>
              <span className="stat-label">Заявок партнёров</span>
            </div>
            <div className="stat-card">
              <span className="stat tabular">{data.stats.visitsConfirmed}</span>
              <span className="stat-label">QR-визитов</span>
            </div>
            <div className="stat-card">
              <span className="stat tabular">{data.stats.bookingsTotal}</span>
              <span className="stat-label">Бронирований</span>
            </div>
            <div className="stat-card">
              <span className="stat tabular">
                {data.stats.proSubscriptions}
              </span>
              <span className="stat-label">PRO-подписок</span>
            </div>
          </div>

          {tab === "moderation" && (
            <div className="stack">
              <h3>Заявки на подключение площадок</h3>
              <div className="grid-2">
                {data.applications.map((a) => (
                  <div key={a.id} className="card stack">
                    <div className="row spread">
                      <strong>{a.venueName}</strong>
                      <span className="status-text status-info">{a.status}</span>
                    </div>
                    <p className="muted">
                      {a.kind} · {a.district} · {a.address}
                      <br />
                      {a.contactName} · {a.contactEmail} · {a.contactPhone}
                    </p>
                    {a.status === "pending" && (
                      <div className="row">
                        <button
                          type="button"
                          className="button button-compact"
                          onClick={() => void reviewApp(a.id, "approved")}
                        >
                          Одобрить и создать
                        </button>
                        <button
                          type="button"
                          className="button danger button-compact"
                          onClick={() => void reviewApp(a.id, "rejected")}
                        >
                          Отклонить
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <h3>Модерация событий</h3>
              <div className="grid-2">
                {data.events.map((ev) => (
                  <div key={ev.id} className="card stack">
                    <div className="row spread">
                      <strong>{ev.name}</strong>
                      <span className="status-text status-info">{ev.status}</span>
                    </div>
                    <div className="meta-line tabular">
                      <span>{ev.venueName}</span>
                      <span>·</span>
                      <span>{ev.categoryLabel}</span>
                      <span>·</span>
                      <span>
                        {formatRuDate(ev.startsAt)} {formatRuTime(ev.startsAt)}
                      </span>
                    </div>
                    <div className="row">
                      <button
                        type="button"
                        className="button button-compact"
                        onClick={() =>
                          void moderate("events", ev.id, "approved")
                        }
                      >
                        Одобрить
                      </button>
                      <button
                        type="button"
                        className="button secondary button-compact"
                        onClick={() =>
                          void moderate("events", ev.id, "changes_requested")
                        }
                      >
                        На доработку
                      </button>
                      <button
                        type="button"
                        className="button danger button-compact"
                        onClick={() => void moderate("events", ev.id, "hidden")}
                      >
                        Скрыть
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <h3>Заведения</h3>
              <div className="grid-2">
                {data.venues.map((v) => (
                  <div key={v.id} className="card row spread">
                    <div>
                      <strong>{v.name}</strong>
                      <div className="meta-line">
                        <span>{v.district}</span>
                        <span>·</span>
                        <span>{v.status}</span>
                      </div>
                    </div>
                    <div className="row">
                      <button
                        type="button"
                        className="button button-compact"
                        onClick={() =>
                          void moderate("venues", v.id, "approved")
                        }
                      >
                        Одобрить
                      </button>
                      <button
                        type="button"
                        className="button secondary button-compact"
                        onClick={() => void moderate("venues", v.id, "hidden")}
                      >
                        Скрыть
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "platform" && (
            <div className="grid-2">
              <div className="card stack">
                <h3>Категории (Этап 1 и Этап 2)</h3>
                {data.categories.map((cat) => (
                  <div key={cat.id} className="row spread">
                    <span>
                      {cat.label} (Этап {cat.stage})
                    </span>
                    <button
                      type="button"
                      className="button secondary button-compact"
                      onClick={() => void toggleCategory(cat.id, !cat.isActive)}
                    >
                      {cat.isActive ? "Выключить" : "Включить"}
                    </button>
                  </div>
                ))}
              </div>

              <div className="card stack">
                <h3>Масштабирование на города РФ</h3>
                {data.cities.map((c) => (
                  <div key={c.id} className="row spread">
                    <span>
                      {c.name} ({c.slug})
                    </span>
                    <button
                      type="button"
                      className="button secondary button-compact"
                      onClick={() => void toggleCity(c.id, !c.isActive)}
                    >
                      {c.isActive ? "Активен" : "Отключён"}
                    </button>
                  </div>
                ))}
                <form
                  className="stack"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void addCity();
                  }}
                >
                  <div className="grid-2">
                    <input
                      required
                      placeholder="Slug (krasnodar)"
                      value={citySlug}
                      onChange={(e) => setCitySlug(e.target.value)}
                    />
                    <input
                      required
                      placeholder="Название (Краснодар)"
                      value={cityName}
                      onChange={(e) => setCityName(e.target.value)}
                    />
                  </div>
                  <div className="grid-2">
                    <input
                      type="number"
                      step="0.0001"
                      value={cityLat}
                      onChange={(e) => setCityLat(Number(e.target.value))}
                    />
                    <input
                      type="number"
                      step="0.0001"
                      value={cityLng}
                      onChange={(e) => setCityLng(Number(e.target.value))}
                    />
                  </div>
                  <button type="submit" className="button button-compact">
                    Добавить город
                  </button>
                </form>
              </div>

              <form
                className="card stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  void assignEmployee();
                }}
              >
                <h3>Привязать сотрудника к площадке</h3>
                <select
                  value={assignVenueId}
                  onChange={(e) => setAssignVenueId(Number(e.target.value))}
                >
                  {data.venues.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
                <input
                  required
                  placeholder="Имя сотрудника"
                  value={assignName}
                  onChange={(e) => setAssignName(e.target.value)}
                />
                <input
                  required
                  type="email"
                  placeholder="Email Google"
                  value={assignEmail}
                  onChange={(e) => setAssignEmail(e.target.value)}
                />
                <select
                  value={assignRole}
                  onChange={(e) =>
                    setAssignRole(e.target.value as typeof assignRole)
                  }
                >
                  <option value="partner_owner">Владелец</option>
                  <option value="partner_manager">Управляющий</option>
                  <option value="partner_smm">SMM</option>
                  <option value="partner_staff">Персонал QR</option>
                </select>
                <button type="submit" className="button button-compact">
                  Назначить
                </button>
              </form>

              <div className="card stack">
                <h3>Партнёры и пользователи</h3>
                {data.partners.map((p) => (
                  <div key={p.id} className="row spread">
                    <span>
                      {p.name} ({p.status})
                    </span>
                    <button
                      type="button"
                      className="button secondary button-compact"
                      onClick={() =>
                        void setPartnerStatus(
                          p.id,
                          p.status === "active" ? "blocked" : "active",
                        )
                      }
                    >
                      {p.status === "active" ? "Заблокировать" : "Активировать"}
                    </button>
                  </div>
                ))}
                {data.users.map((u) => (
                  <div key={u.id} className="row spread">
                    <span>
                      {u.email} ({u.isBlocked ? "Заблокирован" : "Активен"})
                    </span>
                    <button
                      type="button"
                      className="button secondary button-compact"
                      onClick={() => void toggleUserBlock(u.id, !u.isBlocked)}
                    >
                      {u.isBlocked ? "Разблокировать" : "Блок"}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "comms" && (
            <div className="grid-2">
              <form
                className="card stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendPush();
                }}
              >
                <h3>Отправить push-уведомление</h3>
                <input
                  required
                  placeholder="Заголовок"
                  value={pushTitle}
                  onChange={(e) => setPushTitle(e.target.value)}
                />
                <textarea
                  required
                  placeholder="Текст рассылки…"
                  value={pushBody}
                  onChange={(e) => setPushBody(e.target.value)}
                />
                <button type="submit" className="button">
                  Разослать всем пользователям
                </button>
              </form>

              <form
                className="card stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  void createAd();
                }}
              >
                <h3>Рекламные размещения</h3>
                <input
                  required
                  placeholder="Текст промо-плашки"
                  value={adTitle}
                  onChange={(e) => setAdTitle(e.target.value)}
                />
                <select
                  value={adSlot}
                  onChange={(e) =>
                    setAdSlot(e.target.value as typeof adSlot)
                  }
                >
                  <option value="catalog_top">Верх каталога</option>
                  <option value="hero">Hero-баннер</option>
                  <option value="map_spotlight">Выделение на карте</option>
                </select>
                <button type="submit" className="button button-compact">
                  Создать размещение
                </button>
                {data.ads.map((ad) => (
                  <div key={ad.id} className="history-item">
                    <strong>{ad.title}</strong> · {ad.slot} ·{" "}
                    {ad.isActive ? "Активно" : "Выкл"}
                  </div>
                ))}
              </form>

              <div className="card stack">
                <h3>Жалобы и обращения</h3>
                {data.complaints.length ? (
                  data.complaints.map((c) => (
                    <div key={c.id} className="stack history-item">
                      <strong>
                        {c.entityType} #{c.entityId}: {c.reason} ({c.status})
                      </strong>
                      <span>{c.details}</span>
                      {c.status === "open" && (
                        <div className="row">
                          <button
                            type="button"
                            className="button button-compact"
                            onClick={() =>
                              void resolveComplaint(c.id, "resolved")
                            }
                          >
                            Решено
                          </button>
                          <button
                            type="button"
                            className="button secondary button-compact"
                            onClick={() =>
                              void resolveComplaint(c.id, "dismissed")
                            }
                          >
                            Отклонить
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                ) : (
                  <p className="muted">Открытых жалоб нет.</p>
                )}
              </div>
            </div>
          )}

          {tab === "logs" && (
            <div className="grid-2">
              <div className="card stack">
                <h3>Подтверждённые QR-визиты</h3>
                {data.visits.map((v) => (
                  <div key={v.id} className="history-item tabular">
                    <strong>{v.venueName}</strong> · {v.guestEmail} ·{" "}
                    {formatRuDate(v.verifiedAt)} {formatRuTime(v.verifiedAt)}
                  </div>
                ))}
              </div>

              <div className="card stack">
                <h3>Журнал аудита</h3>
                {data.auditLogs.map((log) => (
                  <div key={log.id} className="history-item">
                    <strong>{log.action}</strong> ({log.actorEmail}) —{" "}
                    {log.reason}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
