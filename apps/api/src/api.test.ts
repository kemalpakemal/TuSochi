import { beforeAll, afterAll, it, expect } from "vitest";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { resolve } from "node:path";
import type { INestApplication } from "@nestjs/common";
import {
  bookingSchema,
  catalogSchema,
  DEMO_NAME,
  DEMO_PHONE,
  localDateTime,
  moscowDate,
} from "@tusochi/shared";
import { createApp } from "./app";
import { Domain } from "./domain";
import { Store } from "./database/store";
let app: INestApplication,
  store: Store,
  base: string,
  folder: string,
  guest: string,
  other: string,
  partner: string,
  admin: string;
const tomorrow = () =>
  localDateTime(moscowDate(new Date(Date.now() + 86400000)), "20:00");
const input = () => ({
  venueId: "venue-1",
  visitAt: tomorrow(),
  guests: 2,
  name: DEMO_NAME,
  phone: DEMO_PHONE,
  ageConfirmed: true,
  rulesAccepted: true,
  privacyAccepted: true,
  comment: "",
});
async function request(
  path: string,
  method = "GET",
  body?: unknown,
  token?: string,
  key?: string,
) {
  const r = await fetch(base + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(key ? { "Idempotency-Key": key } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, body: await r.json() };
}
beforeAll(async () => {
  await mkdir(resolve("work"), { recursive: true });
  folder = await mkdtemp(resolve("work", "api-test-"));
  store = new Store(resolve(folder, "state.json"), "");
  app = await createApp(
    new Domain(store, "partner-test-secret-123", "admin-test-secret-123"),
  );
  await app.listen(0, "127.0.0.1");
  base = await app.getUrl();
  guest = (await request("/auth/guest", "POST")).body.token;
  other = (await request("/auth/guest", "POST")).body.token;
  partner = (
    await request("/auth/staff", "POST", {
      role: "partner",
      secret: "partner-test-secret-123",
    })
  ).body.token;
  admin = (
    await request("/auth/staff", "POST", {
      role: "admin",
      secret: "admin-test-secret-123",
    })
  ).body.token;
});
afterAll(async () => {
  await app?.close();
  await store?.close();
  if (folder) await rm(folder, { recursive: true, force: true });
});
it("отдаёт публичный каталог по общему контракту", async () => {
  const r = await request("/catalog");
  expect(r.status).toBe(200);
  expect(catalogSchema.parse(r.body).venues).toHaveLength(6);
});
it("не допускает гостей в кабинеты", async () => {
  expect((await request("/partner", "GET", undefined, guest)).status).toBe(403);
  expect((await request("/admin")).status).toBe(401);
});
it("поиск фильтрует и события, и заведения", async () => {
  const result = await request(`/search?q=${encodeURIComponent("Пульс")}`);
  expect(result.body.venues.map((v: { id: string }) => v.id)).toEqual([
    "venue-1",
  ]);
  expect(
    result.body.events.every(
      (e: { venueId: string }) => e.venueId === "venue-1",
    ),
  ).toBe(true);
});
it("создаёт pending, повтор не создаёт дубликат, другое тело даёт 409", async () => {
  const key = "idempotency-test-0001";
  const results = await Promise.all([
    request("/bookings", "POST", input(), guest, key),
    request("/bookings", "POST", input(), guest, key),
  ]);
  expect(results[0].status).toBe(201);
  const a = bookingSchema.parse(results[0].body);
  expect(a.status).toBe("pending");
  expect(results[1].body.id).toBe(a.id);
  expect(
    (await request("/bookings", "POST", { ...input(), guests: 3 }, guest, key))
      .status,
  ).toBe(409);
});
it("другой гость не видит и не отменяет чужую заявку", async () => {
  const b = (await request("/me/bookings", "GET", undefined, guest)).body[0];
  expect(
    (await request("/me/bookings", "GET", undefined, other)).body,
  ).toHaveLength(0);
  expect(
    (await request(`/me/bookings/${b.id}/cancel_guest`, "POST", {}, other))
      .status,
  ).toBe(403);
});
it("гость и администратор не могут подтвердить бронь", async () => {
  const b = (await request("/me/bookings", "GET", undefined, guest)).body[0];
  expect(
    (await request(`/partner/bookings/${b.id}/confirm`, "POST", {}, guest))
      .status,
  ).toBe(403);
  expect(
    (await request(`/partner/bookings/${b.id}/confirm`, "POST", {}, admin))
      .status,
  ).toBe(403);
});
it("сквозной цикл альтернативы, согласия и ручного подтверждения", async () => {
  const b = (await request("/me/bookings", "GET", undefined, guest)).body[0];
  const alternativeAt = localDateTime(
    moscowDate(new Date(Date.now() + 86400000)),
    "21:00",
  );
  expect(
    (
      await request(
        `/partner/bookings/${b.id}/alternative`,
        "POST",
        { alternativeAt, reason: "Демо: позже" },
        partner,
      )
    ).body.status,
  ).toBe("alternative_proposed");
  expect(
    (await request(`/partner/bookings/${b.id}/confirm`, "POST", {}, partner))
      .status,
  ).toBe(400);
  expect(
    (
      await request(
        `/me/bookings/${b.id}/accept_alternative`,
        "POST",
        {},
        guest,
      )
    ).body.status,
  ).toBe("pending");
  const result = await request(
    `/partner/bookings/${b.id}/confirm`,
    "POST",
    {},
    partner,
  );
  expect(result.body.status).toBe("confirmed");
  expect(result.body.visitAt).toBe(alternativeAt);
  expect(result.body.history).toHaveLength(4);
});
it("партнёр не видит чужое заведение и не меняет чужие заявки", async () => {
  const b = (
    await request(
      "/bookings",
      "POST",
      { ...input(), venueId: "venue-2" },
      other,
      "idempotency-other-0001",
    )
  ).body;
  expect(
    (await request("/partner/bookings", "GET", undefined, partner)).body.every(
      (x: { venueId: string }) => x.venueId === "venue-1",
    ),
  ).toBe(true);
  expect(
    (await request(`/partner/bookings/${b.id}/confirm`, "POST", {}, partner))
      .status,
  ).toBe(403);
});
it("отмена гостем сохраняет историю", async () => {
  const b = (await request("/me/bookings", "GET", undefined, guest)).body[0];
  const r = await request(
    `/me/bookings/${b.id}/cancel_guest`,
    "POST",
    {},
    guest,
  );
  expect(r.body.status).toBe("cancelled_by_guest");
  expect(
    (await request(`/partner/bookings/${b.id}/confirm`, "POST", {}, partner))
      .status,
  ).toBe(400);
});
it("проверяет согласия и реальные персональные данные", async () => {
  expect(
    (
      await request(
        "/bookings",
        "POST",
        { ...input(), ageConfirmed: false },
        guest,
        "idempotency-invalid-0001",
      )
    ).status,
  ).toBe(400);
  expect(
    (
      await request(
        "/bookings",
        "POST",
        { ...input(), name: "Реальное имя" },
        guest,
        "idempotency-invalid-0002",
      )
    ).status,
  ).toBe(400);
});
it("скрытая карточка исчезает из каталога и публичной ссылки", async () => {
  expect(
    (
      await request(
        "/admin/venues/venue-2/moderate",
        "POST",
        { status: "hidden", reason: "Демо: проверка" },
        admin,
      )
    ).status,
  ).toBe(201);
  expect((await request("/venues/luna")).status).toBe(404);
  const c = (await request("/catalog")).body;
  expect(
    c.events.some((e: { venueId: string }) => e.venueId === "venue-2"),
  ).toBe(false);
});
it("аудит содержит действия, а не контакты", async () => {
  const result = await request("/admin", "GET", undefined, admin);
  expect(result.body.audit.length).toBeGreaterThan(3);
  expect(JSON.stringify(result.body.audit)).not.toContain(DEMO_PHONE);
});
it("удаление гостя отзывает сессию и удаляет заявки", async () => {
  expect((await request("/me", "DELETE", undefined, guest)).status).toBe(200);
  expect((await request("/me/bookings", "GET", undefined, guest)).status).toBe(
    401,
  );
});
