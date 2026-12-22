import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { db } from "../../../../../src/db/index.ts";
import {
  adPlacements,
  auditLogs,
  categories,
  cities,
  complaints,
  employees,
  events,
  favorites,
  media,
  notifications,
  partnerApplications,
  partners,
  payments,
  roles,
  subscriptions,
  userRoles,
  users,
  venues,
  workingHours,
} from "../../../../../src/db/schema.ts";
import {
  ApiError,
  requireAdmin,
  requireAuthUser,
  requirePermission,
  resolveOptionalUser,
} from "../../../lib/auth-server.ts";
import {
  createTableBooking,
  getAdminDashboard,
  getBusinessDashboard,
  getPublicCatalog,
  getPublicEventBySlug,
  getPublicVenueBySlug,
  getUserCabinet,
  isSafeMediaUrl,
  issueQrPass,
  recordAnalytics,
  transitionBookingStatus,
  verifyAndConsumeQrPass,
} from "../../../lib/platform.ts";
import { checkRateLimit } from "../../../lib/rate-limit.ts";
import { DISTRICT_COORDS } from "../../../lib/sochi-time.ts";

function respond(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

async function readJson(req: NextRequest): Promise<unknown> {
  const text = await req.text();
  if (!text.trim()) return {};
  return JSON.parse(text);
}

function queryObject(req: NextRequest) {
  return Object.fromEntries(req.nextUrl.searchParams.entries());
}

function clientIp(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

function handleError(error: unknown) {
  if (error instanceof ApiError) {
    return respond({ message: error.message }, error.status);
  }
  if (error instanceof ZodError) {
    const msg = error.issues
      .map((i) => `${i.path.join(".") || "field"}: ${i.message}`)
      .join("; ");
    return respond({ message: msg }, 400);
  }
  if (error instanceof SyntaxError) {
    return respond({ message: "Некорректный JSON в запросе" }, 400);
  }
  console.error("API route error:", error);
  return respond(
    {
      message:
        error instanceof Error
          ? error.message
          : "Внутренняя ошибка сервера. Повторите попытку позже.",
    },
    500,
  );
}

async function handle(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  try {
    const { path } = await context.params;
    const method = req.method;
    const route = path.join("/");

    // Public Discovery & Health
    if (method === "GET" && route === "health") {
      return respond({ ok: true, database: "cloudsql", version: "1.0.0" });
    }

    if (
      method === "GET" &&
      (route === "catalog" || route === "discovery/map")
    ) {
      return respond(await getPublicCatalog(queryObject(req)));
    }

    if (method === "GET" && path[0] === "venues" && path.length === 2) {
      const data = await getPublicVenueBySlug(path[1]);
      if (!data) throw new ApiError(404, "Заведение не найдено");
      return respond(data);
    }

    if (method === "GET" && path[0] === "events" && path.length === 2) {
      const data = await getPublicEventBySlug(path[1]);
      if (!data) throw new ApiError(404, "Событие не найдено");
      return respond(data);
    }

    if (method === "POST" && route === "analytics/track") {
      if (!checkRateLimit(`track:${clientIp(req)}`, 120, 60_000)) {
        throw new ApiError(429, "Слишком много событий аналитики");
      }
      const data = z
        .object({
          eventType: z.enum([
            "venue_view",
            "event_view",
            "favorite_add",
            "call_click",
            "route_click",
          ]),
          venueId: z.number().int().positive().optional(),
          eventId: z.number().int().positive().optional(),
          categoryId: z.number().int().positive().optional(),
        })
        .parse(await readJson(req));
      const optUser = await resolveOptionalUser(req);
      await recordAnalytics(data.eventType, {
        venueId: data.venueId ?? null,
        eventId: data.eventId ?? null,
        categoryId: data.categoryId ?? null,
        userId: optUser?.user.id ?? null,
        source: "web",
      });
      return respond({ ok: true });
    }

    // Authenticated User Cabinet & Guest Actions
    if (method === "POST" && route === "auth/claim-admin") {
      const ctx = await requireAuthUser(req);
      const claimed = await db.transaction(async (tx) => {
        const [adminRole] = await tx
          .select()
          .from(roles)
          .where(eq(roles.slug, "admin"))
          .limit(1);
        if (!adminRole) {
          throw new ApiError(500, "Роль администратора не инициализирована");
        }
        const existingAdmins = await tx
          .select({ id: userRoles.id })
          .from(userRoles)
          .where(eq(userRoles.roleId, adminRole.id))
          .limit(1);
        if (existingAdmins.length > 0 && !ctx.isAdmin) {
          throw new ApiError(
            403,
            "Администратор платформы уже назначен",
          );
        }
        await tx
          .insert(userRoles)
          .values({ userId: ctx.user.id, roleId: adminRole.id })
          .onConflictDoNothing();
        await tx.insert(auditLogs).values({
          actorUserId: ctx.user.id,
          actorEmail: ctx.user.email,
          actorRole: "admin",
          action: "admin.claimed",
          targetType: "user",
          targetId: String(ctx.user.id),
          reason: "Первичное назначение администратора платформы",
        });
        return true;
      });
      return respond({ claimed });
    }

    if (method === "GET" && route === "me") {
      const ctx = await requireAuthUser(req);
      return respond(await getUserCabinet(ctx));
    }

    if (method === "PATCH" && route === "me") {
      const ctx = await requireAuthUser(req);
      const data = z
        .object({
          displayName: z.string().trim().min(2).max(80).optional(),
          phone: z.string().trim().max(32).optional(),
          ageConfirmed: z.boolean().optional(),
          notificationsEnabled: z.boolean().optional(),
          pushOffersEnabled: z.boolean().optional(),
          pushBookingsEnabled: z.boolean().optional(),
        })
        .parse(await readJson(req));

      const [updated] = await db
        .update(users)
        .set({ ...data, updatedAt: new Date() })
        .where(eq(users.id, ctx.user.id))
        .returning();
      return respond(updated);
    }

    if (method === "DELETE" && route === "me") {
      const ctx = await requireAuthUser(req);
      await db.transaction(async (tx) => {
        await tx.insert(auditLogs).values({
          actorUserId: null,
          actorEmail: "deleted-user",
          actorRole: "guest",
          action: "user.deleted",
          targetType: "user",
          targetId: String(ctx.user.id),
          reason: "Пользователь удалил аккаунт и персональные данные",
        });
        await tx.delete(users).where(eq(users.id, ctx.user.id));
      });
      return respond({ deleted: true });
    }

    if (method === "POST" && route === "notifications/read") {
      const ctx = await requireAuthUser(req);
      await db
        .update(notifications)
        .set({ isRead: true })
        .where(eq(notifications.userId, ctx.user.id));
      return respond({ ok: true });
    }

    if (method === "POST" && route === "favorites/toggle") {
      const ctx = await requireAuthUser(req);
      const data = z
        .object({
          entityType: z.enum(["venue", "event"]),
          entityId: z.number().int().positive(),
        })
        .parse(await readJson(req));

      const existing = await db
        .select()
        .from(favorites)
        .where(
          and(
            eq(favorites.userId, ctx.user.id),
            eq(favorites.entityType, data.entityType),
            eq(favorites.entityId, data.entityId),
          ),
        )
        .limit(1);

      if (existing[0]) {
        await db.delete(favorites).where(eq(favorites.id, existing[0].id));
        return respond({ favorited: false });
      }
      await db.insert(favorites).values({
        userId: ctx.user.id,
        entityType: data.entityType,
        entityId: data.entityId,
      });
      await recordAnalytics("favorite_add", {
        venueId: data.entityType === "venue" ? data.entityId : null,
        eventId: data.entityType === "event" ? data.entityId : null,
        userId: ctx.user.id,
      });
      return respond({ favorited: true });
    }

    if (method === "POST" && route === "qr-passes") {
      if (!checkRateLimit(`qr:${clientIp(req)}`, 30, 60_000)) {
        throw new ApiError(429, "Слишком много запросов на выпуск QR-кода");
      }
      const ctx = await requireAuthUser(req);
      const data = z
        .object({
          venueId: z.number().int().positive(),
          eventId: z.number().int().positive().optional(),
        })
        .parse(await readJson(req));
      return respond(await issueQrPass(ctx, data.venueId, data.eventId), 201);
    }

    if (method === "POST" && route === "bookings") {
      if (!checkRateLimit(`booking:${clientIp(req)}`, 20, 60_000)) {
        throw new ApiError(429, "Слишком много заявок. Подождите минуту");
      }
      const ctx = await requireAuthUser(req);
      const key = req.headers.get("idempotency-key") || "";
      const data = z
        .object({
          venueId: z.number().int().positive(),
          eventId: z.number().int().positive().optional(),
          visitAt: z.string().datetime({ offset: true }),
          guests: z.number().int().min(1).max(20),
          guestName: z.string().trim().min(2).max(80),
          guestPhone: z.string().trim().min(6).max(32),
          comment: z.string().trim().max(300).optional(),
        })
        .parse(await readJson(req));
      return respond(await createTableBooking(ctx, key, data), 201);
    }

    if (
      method === "POST" &&
      path[0] === "me" &&
      path[1] === "bookings" &&
      path.length === 4
    ) {
      const ctx = await requireAuthUser(req);
      const id = Number(path[2]);
      if (!Number.isInteger(id) || id <= 0) {
        throw new ApiError(400, "Некорректный ID заявки");
      }
      const action = z
        .enum(["cancel_guest", "accept_alternative"])
        .parse(path[3]);
      const body = z
        .object({ reason: z.string().trim().max(300).optional() })
        .parse(await readJson(req));
      return respond(
        await transitionBookingStatus(
          { userId: ctx.user.id, email: ctx.user.email, role: "guest" },
          id,
          action,
          body.reason,
        ),
      );
    }

    if (method === "POST" && route === "complaints") {
      if (!checkRateLimit(`complaint:${clientIp(req)}`, 10, 60_000)) {
        throw new ApiError(429, "Слишком много обращений");
      }
      const optUser = await resolveOptionalUser(req);
      const data = z
        .object({
          entityType: z.enum(["venue", "event", "user"]),
          entityId: z.number().int().positive(),
          reason: z.string().trim().min(3).max(120),
          details: z.string().trim().max(600).default(""),
        })
        .parse(await readJson(req));
      const [created] = await db
        .insert(complaints)
        .values({
          reporterUserId: optUser?.user.id ?? null,
          entityType: data.entityType,
          entityId: data.entityId,
          reason: data.reason,
          details: data.details,
          status: "open",
        })
        .returning();
      return respond(created, 201);
    }

    if (method === "POST" && route === "partner-applications") {
      if (!checkRateLimit(`apply:${clientIp(req)}`, 10, 60_000)) {
        throw new ApiError(429, "Слишком много заявок");
      }
      const optUser = await resolveOptionalUser(req);
      const data = z
        .object({
          venueName: z.string().trim().min(2).max(120),
          kind: z.string().trim().min(2).max(80),
          city: z.string().trim().min(2).max(60).default("Сочи"),
          district: z.string().trim().min(2).max(80),
          address: z.string().trim().min(4).max(200),
          contactName: z.string().trim().min(2).max(100),
          contactPhone: z.string().trim().min(6).max(32),
          contactEmail: z.string().trim().email(),
          description: z.string().trim().max(800).default(""),
        })
        .parse(await readJson(req));

      const [created] = await db
        .insert(partnerApplications)
        .values({
          applicantUserId: optUser?.user.id ?? null,
          venueName: data.venueName,
          kind: data.kind,
          city: data.city,
          district: data.district,
          address: data.address,
          contactName: data.contactName,
          contactPhone: data.contactPhone,
          contactEmail: data.contactEmail.toLowerCase(),
          description: data.description,
          status: "pending",
        })
        .returning();
      return respond(created, 201);
    }

    // TuSochi Business (Partner Cabinet)
    if (method === "GET" && route === "business") {
      const ctx = await requireAuthUser(req);
      return respond(await getBusinessDashboard(ctx));
    }

    if (method === "PATCH" && route === "business/venue") {
      const ctx = await requireAuthUser(req);
      const emp = requirePermission(ctx, "venue.edit");
      const data = z
        .object({
          name: z.string().trim().min(2).max(120),
          kind: z.string().trim().min(2).max(80),
          district: z.string().trim().min(2).max(80),
          address: z.string().trim().min(4).max(200),
          description: z.string().trim().min(10).max(1200),
          phone: z.string().trim().min(6).max(32),
          ageLimit: z.string().trim().max(16).default("18+"),
          entryInfo: z.string().trim().max(200).default("Вход свободный"),
          specialOffers: z.string().trim().max(400).default(""),
          rules: z.string().trim().max(600).default(""),
          acceptsBookings: z.boolean(),
          maxGuests: z.number().int().min(1).max(30),
          coverPhoto: z.string().max(220000).optional(),
        })
        .parse(await readJson(req));

      if (data.coverPhoto && !isSafeMediaUrl(data.coverPhoto)) {
        throw new ApiError(400, "Недопустимая ссылка или формат обложки");
      }

      const [updated] = await db
        .update(venues)
        .set({
          ...data,
          coverPhoto: data.coverPhoto ?? undefined,
          status: "pending_review",
          updatedAt: new Date(),
        })
        .where(eq(venues.id, emp.venueId))
        .returning();

      await db.insert(auditLogs).values({
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: emp.roleSlug,
        action: "venue.updated",
        targetType: "venue",
        targetId: String(emp.venueId),
        reason: "Обновление профиля заведения отправлено на модерацию",
      });

      return respond(updated);
    }

    if (method === "PUT" && route === "business/hours") {
      const ctx = await requireAuthUser(req);
      const emp = requirePermission(ctx, "venue.edit");
      const data = z
        .object({
          hours: z
            .array(
              z.object({
                dayOfWeek: z.number().int().min(0).max(6),
                openMinutes: z.number().int().min(0).max(1440),
                closeMinutes: z.number().int().min(0).max(1440),
                isClosed: z.boolean(),
              }),
            )
            .min(1)
            .max(7),
        })
        .parse(await readJson(req));

      await db.transaction(async (tx) => {
        for (const h of data.hours) {
          await tx
            .insert(workingHours)
            .values({
              venueId: emp.venueId,
              dayOfWeek: h.dayOfWeek,
              openMinutes: h.openMinutes,
              closeMinutes: h.closeMinutes,
              isClosed: h.isClosed,
            })
            .onConflictDoUpdate({
              target: [workingHours.venueId, workingHours.dayOfWeek],
              set: {
                openMinutes: h.openMinutes,
                closeMinutes: h.closeMinutes,
                isClosed: h.isClosed,
              },
            });
        }
      });

      return respond({ ok: true });
    }

    if (method === "POST" && route === "business/events") {
      const ctx = await requireAuthUser(req);
      const emp = requirePermission(ctx, "event.manage");
      const data = z
        .object({
          name: z.string().trim().min(2).max(140),
          description: z.string().trim().min(10).max(1500),
          categorySlug: z.string().trim().min(2).max(60),
          artist: z.string().trim().max(120).default(""),
          startsAt: z.string().datetime({ offset: true }),
          endsAt: z.string().datetime({ offset: true }),
          entryInfo: z.string().trim().max(200).default("Вход свободный"),
          priceRub: z.number().int().min(0).max(500000).default(0),
          specialOffers: z.string().trim().max(300).default(""),
          coverPhoto: z.string().max(220000).default("/images/venue-dj.jpg"),
        })
        .parse(await readJson(req));

      if (Date.parse(data.endsAt) <= Date.parse(data.startsAt)) {
        throw new ApiError(400, "Время окончания должно быть позже начала");
      }
      if (data.coverPhoto && !isSafeMediaUrl(data.coverPhoto)) {
        throw new ApiError(400, "Недопустимая ссылка обложки");
      }

      const [cat] = await db
        .select()
        .from(categories)
        .where(
          and(eq(categories.slug, data.categorySlug), eq(categories.isActive, true)),
        )
        .limit(1);
      if (!cat) {
        throw new ApiError(400, "Выбранная категория недоступна");
      }

      const slug = `event-${emp.venueId}-${Date.now()}`;
      const [created] = await db
        .insert(events)
        .values({
          slug,
          venueId: emp.venueId,
          categoryId: cat.id,
          name: data.name,
          description: data.description,
          artist: data.artist,
          startsAt: new Date(data.startsAt),
          endsAt: new Date(data.endsAt),
          entryInfo: data.entryInfo,
          priceRub: data.priceRub,
          ageLabel: "18+",
          specialOffers: data.specialOffers,
          status: "pending_review",
          contentConsent: true,
          coverPhoto: data.coverPhoto,
        })
        .returning();

      await db.insert(auditLogs).values({
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: emp.roleSlug,
        action: "event.created",
        targetType: "event",
        targetId: String(created.id),
        reason: "Событие отправлено на модерацию",
      });

      return respond(created, 201);
    }

    if (
      method === "PATCH" &&
      path[0] === "business" &&
      path[1] === "events" &&
      path.length === 3
    ) {
      const ctx = await requireAuthUser(req);
      const emp = requirePermission(ctx, "event.manage");
      const eventId = Number(path[2]);
      if (!Number.isInteger(eventId) || eventId <= 0) {
        throw new ApiError(400, "Некорректный ID события");
      }

      const [existing] = await db
        .select()
        .from(events)
        .where(and(eq(events.id, eventId), eq(events.venueId, emp.venueId)))
        .limit(1);
      if (!existing) {
        throw new ApiError(404, "Событие не найдено в вашем заведении");
      }

      const data = z
        .object({
          name: z.string().trim().min(2).max(140),
          description: z.string().trim().min(10).max(1500),
          categorySlug: z.string().trim().min(2).max(60),
          artist: z.string().trim().max(120).default(""),
          startsAt: z.string().datetime({ offset: true }),
          endsAt: z.string().datetime({ offset: true }),
          entryInfo: z.string().trim().max(200).default("Вход свободный"),
          priceRub: z.number().int().min(0).max(500000).default(0),
          specialOffers: z.string().trim().max(300).default(""),
          coverPhoto: z.string().max(220000).optional(),
        })
        .parse(await readJson(req));

      if (Date.parse(data.endsAt) <= Date.parse(data.startsAt)) {
        throw new ApiError(400, "Время окончания должно быть позже начала");
      }

      const [cat] = await db
        .select()
        .from(categories)
        .where(eq(categories.slug, data.categorySlug))
        .limit(1);
      if (!cat) throw new ApiError(400, "Категория не найдена");

      const [updated] = await db
        .update(events)
        .set({
          name: data.name,
          description: data.description,
          categoryId: cat.id,
          artist: data.artist,
          startsAt: new Date(data.startsAt),
          endsAt: new Date(data.endsAt),
          entryInfo: data.entryInfo,
          priceRub: data.priceRub,
          specialOffers: data.specialOffers,
          coverPhoto: data.coverPhoto ?? existing.coverPhoto,
          status: "pending_review",
          updatedAt: new Date(),
        })
        .where(eq(events.id, eventId))
        .returning();

      return respond(updated);
    }

    if (method === "POST" && route === "business/media") {
      const ctx = await requireAuthUser(req);
      const emp = requirePermission(ctx, "media.manage");
      const data = z
        .object({
          kind: z.enum(["photo", "video"]).default("photo"),
          url: z.string().trim().min(3).max(220000),
          caption: z.string().trim().max(160).default(""),
        })
        .parse(await readJson(req));

      if (!isSafeMediaUrl(data.url)) {
        throw new ApiError(400, "Недопустимая ссылка или формат медиа");
      }

      const [created] = await db
        .insert(media)
        .values({
          entityType: "venue",
          entityId: emp.venueId,
          kind: data.kind,
          url: data.url,
          caption: data.caption,
        })
        .returning();
      return respond(created, 201);
    }

    if (
      method === "DELETE" &&
      path[0] === "business" &&
      path[1] === "media" &&
      path.length === 3
    ) {
      const ctx = await requireAuthUser(req);
      const emp = requirePermission(ctx, "media.manage");
      const mediaId = Number(path[2]);
      await db
        .delete(media)
        .where(
          and(
            eq(media.id, mediaId),
            eq(media.entityType, "venue"),
            eq(media.entityId, emp.venueId),
          ),
        );
      return respond({ deleted: true });
    }

    if (method === "POST" && route === "business/qr/verify") {
      if (!checkRateLimit(`qrverify:${clientIp(req)}`, 60, 60_000)) {
        throw new ApiError(429, "Слишком много проверок QR-кодов");
      }
      const ctx = await requireAuthUser(req);
      const emp = requirePermission(ctx, "qr.scan");
      const data = z
        .object({ code: z.string().trim().min(4).max(64) })
        .parse(await readJson(req));
      return respond(await verifyAndConsumeQrPass(emp, ctx.user.id, data.code));
    }

    if (
      method === "POST" &&
      path[0] === "business" &&
      path[1] === "bookings" &&
      path.length === 4
    ) {
      const ctx = await requireAuthUser(req);
      const emp = requirePermission(ctx, "booking.manage");
      const bookingId = Number(path[2]);
      const action = z
        .enum([
          "confirm",
          "decline",
          "alternative",
          "cancel_venue",
          "complete",
          "no_show",
        ])
        .parse(path[3]);
      const body = z
        .object({
          reason: z.string().trim().max(300).default(""),
          alternativeAt: z.string().datetime({ offset: true }).optional(),
        })
        .parse(await readJson(req));

      return respond(
        await transitionBookingStatus(
          {
            userId: ctx.user.id,
            email: ctx.user.email,
            role: "partner",
            venueId: emp.venueId,
          },
          bookingId,
          action,
          body.reason,
          body.alternativeAt,
        ),
      );
    }

    if (method === "POST" && route === "business/employees") {
      const ctx = await requireAuthUser(req);
      const emp = requirePermission(ctx, "staff.manage");
      const data = z
        .object({
          email: z.string().trim().email(),
          name: z.string().trim().min(2).max(100),
          roleSlug: z.enum([
            "partner_manager",
            "partner_smm",
            "partner_staff",
          ]),
        })
        .parse(await readJson(req));

      const normalizedEmail = data.email.toLowerCase();
      const matchedUsers = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, normalizedEmail))
        .limit(1);

      const [created] = await db
        .insert(employees)
        .values({
          partnerId: emp.partnerId,
          venueId: emp.venueId,
          userId: matchedUsers[0]?.id ?? null,
          email: normalizedEmail,
          name: data.name,
          roleSlug: data.roleSlug,
          isActive: true,
        })
        .returning();

      return respond(created, 201);
    }

    if (
      method === "DELETE" &&
      path[0] === "business" &&
      path[1] === "employees" &&
      path.length === 3
    ) {
      const ctx = await requireAuthUser(req);
      const emp = requirePermission(ctx, "staff.manage");
      const targetId = Number(path[2]);
      if (targetId === emp.id) {
        throw new ApiError(400, "Нельзя удалить самого себя");
      }
      await db
        .delete(employees)
        .where(and(eq(employees.id, targetId), eq(employees.venueId, emp.venueId)));
      return respond({ deleted: true });
    }

    if (method === "POST" && route === "business/subscription") {
      const ctx = await requireAuthUser(req);
      const emp = requirePermission(ctx, "subscription.manage");
      const data = z
        .object({ plan: z.enum(["free", "pro"]) })
        .parse(await readJson(req));

      const priceRub = data.plan === "pro" ? 5000 : 0;
      const result = await db.transaction(async (tx) => {
        const [sub] = await tx
          .insert(subscriptions)
          .values({
            partnerId: emp.partnerId,
            plan: data.plan,
            priceRub,
            status: "active",
            startsAt: new Date(),
            endsAt:
              data.plan === "pro"
                ? new Date(Date.now() + 30 * 86400000)
                : null,
          })
          .returning();

        if (priceRub > 0) {
          await tx.insert(payments).values({
            partnerId: emp.partnerId,
            subscriptionId: sub.id,
            amountRub: priceRub,
            currency: "RUB",
            provider: "yookassa",
            status: "succeeded",
            externalRef: `SUB-${sub.id}-${Date.now()}`,
          });
        }

        await tx
          .update(venues)
          .set({
            isFeatured: data.plan === "pro",
            priorityWeight: data.plan === "pro" ? 10 : 0,
          })
          .where(eq(venues.partnerId, emp.partnerId));

        await tx.insert(auditLogs).values({
          actorUserId: ctx.user.id,
          actorEmail: ctx.user.email,
          actorRole: emp.roleSlug,
          action: "subscription.changed",
          targetType: "partner",
          targetId: String(emp.partnerId),
          reason: `Выбран тариф ${data.plan.toUpperCase()} (${priceRub} ₽/мес)`,
        });

        return sub;
      });

      return respond(result, 201);
    }

    // TuSochi Admin Panel
    if (method === "GET" && route === "admin") {
      const ctx = await requireAuthUser(req);
      requireAdmin(ctx);
      return respond(await getAdminDashboard());
    }

    if (
      method === "POST" &&
      path[0] === "admin" &&
      path[1] === "applications" &&
      path[3] === "review" &&
      path.length === 4
    ) {
      const ctx = await requireAuthUser(req);
      requireAdmin(ctx);
      const appId = Number(path[2]);
      const data = z
        .object({
          status: z.enum(["approved", "rejected"]),
          reviewNote: z.string().trim().max(400).default(""),
        })
        .parse(await readJson(req));

      const updated = await db.transaction(async (tx) => {
        const [app] = await tx
          .select()
          .from(partnerApplications)
          .where(eq(partnerApplications.id, appId))
          .limit(1);
        if (!app) throw new ApiError(404, "Заявка не найдена");
        if (app.status !== "pending") {
          throw new ApiError(400, "Заявка уже рассмотрена");
        }

        const [reviewed] = await tx
          .update(partnerApplications)
          .set({
            status: data.status,
            reviewNote: data.reviewNote,
            reviewedByUserId: ctx.user.id,
            reviewedAt: new Date(),
          })
          .where(eq(partnerApplications.id, appId))
          .returning();

        if (data.status === "approved") {
          const [partner] = await tx
            .insert(partners)
            .values({
              name: app.venueName,
              contactEmail: app.contactEmail,
              contactPhone: app.contactPhone,
              status: "active",
            })
            .returning();

          const [sochiCity] = await tx
            .select()
            .from(cities)
            .where(eq(cities.slug, "sochi"))
            .limit(1);

          const coords =
            DISTRICT_COORDS[app.district] ?? DISTRICT_COORDS["Центральный"];

          const [venue] = await tx
            .insert(venues)
            .values({
              slug: `venue-${partner.id}-${Date.now()}`,
              partnerId: partner.id,
              cityId: sochiCity?.id ?? 1,
              name: app.venueName,
              kind: app.kind,
              district: app.district,
              address: app.address,
              latitude: coords.lat,
              longitude: coords.lng,
              description:
                app.description ||
                `${app.kind} в районе ${app.district}, Сочи.`,
              phone: app.contactPhone,
              status: "approved",
              acceptsBookings: true,
              contentConsent: true,
              coverPhoto: "/images/venue-lounge.jpg",
            })
            .returning();

          for (let d = 0; d <= 6; d += 1) {
            await tx.insert(workingHours).values({
              venueId: venue.id,
              dayOfWeek: d,
              openMinutes: 18 * 60,
              closeMinutes: 4 * 60,
              isClosed: false,
            });
          }

          await tx.insert(subscriptions).values({
            partnerId: partner.id,
            plan: "free",
            priceRub: 0,
            status: "active",
          });

          const matchedUsers = await tx
            .select({ id: users.id })
            .from(users)
            .where(eq(users.email, app.contactEmail.toLowerCase()))
            .limit(1);

          await tx.insert(employees).values({
            partnerId: partner.id,
            venueId: venue.id,
            userId: matchedUsers[0]?.id ?? app.applicantUserId ?? null,
            email: app.contactEmail.toLowerCase(),
            name: app.contactName,
            roleSlug: "partner_owner",
            isActive: true,
          });
        }

        await tx.insert(auditLogs).values({
          actorUserId: ctx.user.id,
          actorEmail: ctx.user.email,
          actorRole: "admin",
          action: `application.${data.status}`,
          targetType: "partner_application",
          targetId: String(appId),
          reason: data.reviewNote || `Статус заявки: ${data.status}`,
        });

        return reviewed;
      });

      return respond(updated);
    }

    if (method === "POST" && route === "admin/moderate") {
      const ctx = await requireAuthUser(req);
      requireAdmin(ctx);
      const data = z
        .object({
          kind: z.enum(["venues", "events"]),
          id: z.number().int().positive(),
          status: z.enum([
            "approved",
            "changes_requested",
            "rejected",
            "hidden",
            "pending_review",
          ]),
          reason: z.string().trim().min(2).max(400),
        })
        .parse(await readJson(req));

      if (data.kind === "venues") {
        const [updated] = await db
          .update(venues)
          .set({ status: data.status, updatedAt: new Date() })
          .where(eq(venues.id, data.id))
          .returning();
        if (!updated) throw new ApiError(404, "Заведение не найдено");
      } else {
        const [updated] = await db
          .update(events)
          .set({ status: data.status, updatedAt: new Date() })
          .where(eq(events.id, data.id))
          .returning();
        if (!updated) throw new ApiError(404, "Событие не найдено");
      }

      await db.insert(auditLogs).values({
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: "admin",
        action: `${data.kind}.moderated`,
        targetType: data.kind,
        targetId: String(data.id),
        reason: `${data.status}: ${data.reason}`,
      });

      return respond({ ok: true });
    }

    if (
      method === "PATCH" &&
      path[0] === "admin" &&
      path[1] === "partners" &&
      path[3] === "status" &&
      path.length === 4
    ) {
      const ctx = await requireAuthUser(req);
      requireAdmin(ctx);
      const partnerId = Number(path[2]);
      const data = z
        .object({ status: z.enum(["active", "suspended", "blocked"]) })
        .parse(await readJson(req));

      const [updated] = await db
        .update(partners)
        .set({ status: data.status })
        .where(eq(partners.id, partnerId))
        .returning();
      if (!updated) throw new ApiError(404, "Партнёр не найден");

      await db.insert(auditLogs).values({
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: "admin",
        action: "partner.status",
        targetType: "partner",
        targetId: String(partnerId),
        reason: `Статус партнёра изменён на ${data.status}`,
      });
      return respond(updated);
    }

    if (
      method === "PATCH" &&
      path[0] === "admin" &&
      path[1] === "users" &&
      path[3] === "block" &&
      path.length === 4
    ) {
      const ctx = await requireAuthUser(req);
      requireAdmin(ctx);
      const userId = Number(path[2]);
      if (userId === ctx.user.id) {
        throw new ApiError(400, "Нельзя заблокировать собственный аккаунт");
      }
      const data = z
        .object({ isBlocked: z.boolean() })
        .parse(await readJson(req));
      const [updated] = await db
        .update(users)
        .set({ isBlocked: data.isBlocked, updatedAt: new Date() })
        .where(eq(users.id, userId))
        .returning();
      if (!updated) throw new ApiError(404, "Пользователь не найден");
      await db.insert(auditLogs).values({
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: "admin",
        action: data.isBlocked ? "user.blocked" : "user.unblocked",
        targetType: "user",
        targetId: String(userId),
        reason: data.isBlocked ? "Блокировка пользователя" : "Разблокировка",
      });
      return respond(updated);
    }

    if (
      method === "PATCH" &&
      path[0] === "admin" &&
      path[1] === "categories" &&
      path.length === 3
    ) {
      const ctx = await requireAuthUser(req);
      requireAdmin(ctx);
      const catId = Number(path[2]);
      const data = z
        .object({ isActive: z.boolean() })
        .parse(await readJson(req));
      const [updated] = await db
        .update(categories)
        .set({ isActive: data.isActive })
        .where(eq(categories.id, catId))
        .returning();
      return respond(updated);
    }

    if (method === "POST" && route === "admin/cities") {
      const ctx = await requireAuthUser(req);
      requireAdmin(ctx);
      const data = z
        .object({
          slug: z.string().trim().min(2).max(40),
          name: z.string().trim().min(2).max(80),
          centerLat: z.number().min(-90).max(90),
          centerLng: z.number().min(-180).max(180),
          isActive: z.boolean().default(true),
        })
        .parse(await readJson(req));
      const [created] = await db
        .insert(cities)
        .values(data)
        .returning();
      return respond(created, 201);
    }

    if (
      method === "PATCH" &&
      path[0] === "admin" &&
      path[1] === "cities" &&
      path.length === 3
    ) {
      const ctx = await requireAuthUser(req);
      requireAdmin(ctx);
      const cityId = Number(path[2]);
      const data = z
        .object({ isActive: z.boolean() })
        .parse(await readJson(req));
      const [updated] = await db
        .update(cities)
        .set({ isActive: data.isActive })
        .where(eq(cities.id, cityId))
        .returning();
      return respond(updated);
    }

    if (
      method === "POST" &&
      path[0] === "admin" &&
      path[1] === "complaints" &&
      path[3] === "resolve" &&
      path.length === 4
    ) {
      const ctx = await requireAuthUser(req);
      requireAdmin(ctx);
      const complaintId = Number(path[2]);
      const data = z
        .object({
          status: z.enum(["resolved", "dismissed"]),
          resolutionNote: z.string().trim().max(400).default(""),
        })
        .parse(await readJson(req));
      const [updated] = await db
        .update(complaints)
        .set({
          status: data.status,
          resolutionNote: data.resolutionNote,
          resolvedByUserId: ctx.user.id,
          resolvedAt: new Date(),
        })
        .where(eq(complaints.id, complaintId))
        .returning();
      return respond(updated);
    }

    if (method === "POST" && route === "admin/ads") {
      const ctx = await requireAuthUser(req);
      requireAdmin(ctx);
      const data = z
        .object({
          title: z.string().trim().min(2).max(120),
          venueId: z.number().int().positive().optional(),
          slot: z.enum(["hero", "catalog_top", "map_spotlight"]),
          priority: z.number().int().min(1).max(100).default(5),
        })
        .parse(await readJson(req));
      const [created] = await db
        .insert(adPlacements)
        .values({
          title: data.title,
          venueId: data.venueId ?? null,
          slot: data.slot,
          priority: data.priority,
          startsAt: new Date(),
          endsAt: new Date(Date.now() + 14 * 86400000),
          isActive: true,
        })
        .returning();
      return respond(created, 201);
    }

    if (
      method === "PATCH" &&
      path[0] === "admin" &&
      path[1] === "ads" &&
      path.length === 3
    ) {
      const ctx = await requireAuthUser(req);
      requireAdmin(ctx);
      const adId = Number(path[2]);
      const data = z
        .object({ isActive: z.boolean() })
        .parse(await readJson(req));
      const [updated] = await db
        .update(adPlacements)
        .set({ isActive: data.isActive })
        .where(eq(adPlacements.id, adId))
        .returning();
      return respond(updated);
    }

    if (method === "POST" && route === "admin/push") {
      const ctx = await requireAuthUser(req);
      requireAdmin(ctx);
      const data = z
        .object({
          title: z.string().trim().min(2).max(120),
          body: z.string().trim().min(4).max(400),
          targetRole: z.enum(["all", "user", "partner"]).default("all"),
        })
        .parse(await readJson(req));
      const [created] = await db
        .insert(notifications)
        .values({
          userId: null,
          targetRole: data.targetRole,
          title: data.title,
          body: data.body,
          kind: "push",
        })
        .returning();
      await db.insert(auditLogs).values({
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: "admin",
        action: "push.sent",
        targetType: "notification",
        targetId: String(created.id),
        reason: `Рассылка: ${data.title}`,
      });
      return respond(created, 201);
    }

    if (method === "POST" && route === "admin/assign-employee") {
      const ctx = await requireAuthUser(req);
      requireAdmin(ctx);
      const data = z
        .object({
          venueId: z.number().int().positive(),
          email: z.string().trim().email(),
          name: z.string().trim().min(2).max(100),
          roleSlug: z.enum([
            "partner_owner",
            "partner_manager",
            "partner_smm",
            "partner_staff",
          ]),
        })
        .parse(await readJson(req));

      const [venue] = await db
        .select()
        .from(venues)
        .where(eq(venues.id, data.venueId))
        .limit(1);
      if (!venue) throw new ApiError(404, "Заведение не найдено");

      const normalizedEmail = data.email.toLowerCase();
      const [u] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, normalizedEmail))
        .limit(1);

      const [created] = await db
        .insert(employees)
        .values({
          partnerId: venue.partnerId,
          venueId: venue.id,
          userId: u?.id ?? null,
          email: normalizedEmail,
          name: data.name,
          roleSlug: data.roleSlug,
          isActive: true,
        })
        .returning();

      await db.insert(auditLogs).values({
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: "admin",
        action: "employee.assigned",
        targetType: "venue",
        targetId: String(venue.id),
        reason: `Назначен ${data.roleSlug} (${normalizedEmail})`,
      });

      return respond(created, 201);
    }

    return respond({ message: "Маршрут не найден" }, 404);
  } catch (error) {
    return handleError(error);
  }
}

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const PUT = handle;
export const DELETE = handle;
