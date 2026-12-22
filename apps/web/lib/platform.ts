import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import QRCode from "qrcode";
import { z } from "zod";
import { db } from "../../../src/db/index.ts";
import {
  adPlacements,
  analyticsEvents,
  auditLogs,
  bookings,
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
  qrPasses,
  roles,
  subscriptions,
  userRoles,
  users,
  venues,
  visits,
  workingHours,
  type BookingHistoryEntry,
} from "../../../src/db/schema.ts";
import { ApiError, type AuthUserContext } from "./auth-server.ts";
import {
  DISTRICT_COORDS,
  estimateEtaMinutes,
  haversineDistanceKm,
  isEventVisibleInMode,
  isVenueOpenAt,
  moscowDateString,
} from "./sochi-time.ts";

const sha256 = (value: string) =>
  createHash("sha256").update(value).digest("hex");

export const catalogFilterSchema = z.object({
  q: z.string().max(120).optional(),
  district: z.string().max(80).optional(),
  category: z.string().max(60).optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  mode: z.enum(["now", "tonight", "date", "all"]).default("tonight"),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  maxDistanceKm: z.coerce.number().min(1).max(200).optional(),
  city: z.string().max(60).default("sochi"),
});

export type CatalogFilters = z.infer<typeof catalogFilterSchema>;

export function isSafeMediaUrl(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed.startsWith("/images/")) return true;
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed.length <= 220_000;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export async function getPublicCatalog(rawFilters: Partial<CatalogFilters> = {}) {
  try {
    const filters = catalogFilterSchema.parse(rawFilters);
    const now = new Date();

    const activeCities = await db
      .select()
      .from(cities)
      .where(eq(cities.isActive, true))
      .orderBy(cities.id);

    const targetCity =
      activeCities.find((c) => c.slug === filters.city) ?? activeCities[0];

    const activeCategories = await db
      .select()
      .from(categories)
      .where(eq(categories.isActive, true))
      .orderBy(categories.sortOrder);

    const venueRows = await db
      .select({
        venue: venues,
        partnerStatus: partners.status,
      })
      .from(venues)
      .innerJoin(partners, eq(venues.partnerId, partners.id))
      .where(
        and(
          eq(venues.status, "approved"),
          eq(partners.status, "active"),
          targetCity ? eq(venues.cityId, targetCity.id) : sql`true`,
        ),
      );

    const venueIds = venueRows.map((r) => r.venue.id);

    const hoursRows = venueIds.length
      ? await db
          .select()
          .from(workingHours)
          .where(inArray(workingHours.venueId, venueIds))
      : [];

    const mediaRows = venueIds.length
      ? await db
          .select()
          .from(media)
          .where(
            and(
              eq(media.entityType, "venue"),
              inArray(media.entityId, venueIds),
            ),
          )
          .orderBy(media.sortOrder)
      : [];

    const eventRows = venueIds.length
      ? await db
          .select({
            event: events,
            categorySlug: categories.slug,
            categoryLabel: categories.label,
          })
          .from(events)
          .innerJoin(categories, eq(events.categoryId, categories.id))
          .where(
            and(
              eq(events.status, "approved"),
              inArray(events.venueId, venueIds),
              gte(events.endsAt, now),
            ),
          )
          .orderBy(events.startsAt)
      : [];

    const originLat =
      filters.lat ??
      (filters.district ? DISTRICT_COORDS[filters.district]?.lat : undefined) ??
      targetCity?.centerLat ??
      43.585472;
    const originLng =
      filters.lng ??
      (filters.district ? DISTRICT_COORDS[filters.district]?.lng : undefined) ??
      targetCity?.centerLng ??
      39.723098;

    const hoursByVenue = new Map<number, typeof hoursRows>();
    for (const h of hoursRows) {
      const list = hoursByVenue.get(h.venueId) ?? [];
      list.push(h);
      hoursByVenue.set(h.venueId, list);
    }

    const mediaByVenue = new Map<number, typeof mediaRows>();
    for (const m of mediaRows) {
      const list = mediaByVenue.get(m.entityId) ?? [];
      list.push(m);
      mediaByVenue.set(m.entityId, list);
    }

    const enrichedVenues = venueRows.map(({ venue }) => {
      const vHours = hoursByVenue.get(venue.id) ?? [];
      const openNow = isVenueOpenAt(vHours, now);
      const distanceKm = haversineDistanceKm(
        originLat,
        originLng,
        venue.latitude,
        venue.longitude,
      );
      return {
        ...venue,
        hours: vHours,
        media: mediaByVenue.get(venue.id) ?? [],
        openNow,
        distanceKm,
        etaAutoMin: estimateEtaMinutes(distanceKm, "auto"),
        etaWalkMin: estimateEtaMinutes(distanceKm, "pd"),
      };
    });

    const venueMap = new Map(enrichedVenues.map((v) => [v.id, v]));

    const queryLower = filters.q?.trim().toLocaleLowerCase("ru") ?? "";

    const filteredEvents = eventRows
      .filter(({ event, categorySlug }) => {
        const venue = venueMap.get(event.venueId);
        if (!venue) return false;
        if (filters.district && venue.district !== filters.district) return false;
        if (filters.category && categorySlug !== filters.category) return false;
        if (
          filters.maxDistanceKm &&
          venue.distanceKm > filters.maxDistanceKm
        ) {
          return false;
        }
        if (filters.mode === "now" && !venue.openNow) return false;
        if (
          !isEventVisibleInMode(
            new Date(event.startsAt),
            new Date(event.endsAt),
            filters.mode,
            filters.date,
            now,
          )
        ) {
          return false;
        }
        if (queryLower) {
          const hay = `${event.name} ${event.artist} ${venue.name} ${venue.kind}`.toLocaleLowerCase("ru");
          if (!hay.includes(queryLower)) return false;
        }
        return true;
      })
      .map(({ event, categorySlug, categoryLabel }) => {
        const venue = venueMap.get(event.venueId)!;
        return {
          ...event,
          startsAt: new Date(event.startsAt).toISOString(),
          endsAt: new Date(event.endsAt).toISOString(),
          categorySlug,
          categoryLabel,
          venueName: venue.name,
          venueSlug: venue.slug,
          venueDistrict: venue.district,
          venueAddress: venue.address,
          venueLatitude: venue.latitude,
          venueLongitude: venue.longitude,
          venuePhone: venue.phone,
          venueOpenNow: venue.openNow,
          distanceKm: venue.distanceKm,
          etaAutoMin: venue.etaAutoMin,
          priorityWeight: venue.priorityWeight,
        };
      })
      .sort((a, b) => {
        if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
        return a.startsAt.localeCompare(b.startsAt);
      });

    const activeEventCountByVenue = new Map<number, number>();
    for (const ev of filteredEvents) {
      activeEventCountByVenue.set(
        ev.venueId,
        (activeEventCountByVenue.get(ev.venueId) ?? 0) + 1,
      );
    }

    const filteredVenues = enrichedVenues
      .filter((v) => {
        if (filters.district && v.district !== filters.district) return false;
        if (filters.maxDistanceKm && v.distanceKm > filters.maxDistanceKm)
          return false;
        if (filters.mode === "now") {
          if (!v.openNow) return false;
          if ((activeEventCountByVenue.get(v.id) ?? 0) === 0) return false;
        }
        if (queryLower) {
          const hay = `${v.name} ${v.kind} ${v.district} ${v.description}`.toLocaleLowerCase("ru");
          if (!hay.includes(queryLower)) return false;
        }
        return true;
      })
      .map((v) => ({
        ...v,
        activeEventsCount: activeEventCountByVenue.get(v.id) ?? 0,
      }))
      .sort((a, b) => b.priorityWeight - a.priorityWeight || a.distanceKm - b.distanceKm);

    const ads = await db
      .select()
      .from(adPlacements)
      .where(
        and(
          eq(adPlacements.isActive, true),
          gte(adPlacements.endsAt, now),
        ),
      )
      .orderBy(desc(adPlacements.priority));

    return {
      cities: activeCities,
      categories: activeCategories,
      venues: filteredVenues,
      events: filteredEvents,
      ads,
      generatedAt: now.toISOString(),
      sochiDate: moscowDateString(now),
    };
  } catch (error) {
    if (error instanceof z.ZodError) {
      throw new ApiError(400, "Некорректные параметры фильтрации");
    }
    console.error("Failed to load public catalog:", error);
    throw new Error("Не удалось загрузить каталог заведений и событий", {
      cause: error,
    });
  }
}

export async function getPublicVenueBySlug(slug: string) {
  try {
    const rows = await db
      .select({
        venue: venues,
        partnerStatus: partners.status,
      })
      .from(venues)
      .innerJoin(partners, eq(venues.partnerId, partners.id))
      .where(
        and(
          eq(venues.slug, slug),
          eq(venues.status, "approved"),
          eq(partners.status, "active"),
        ),
      )
      .limit(1);

    if (!rows[0]) return null;
    const venue = rows[0].venue;

    const hours = await db
      .select()
      .from(workingHours)
      .where(eq(workingHours.venueId, venue.id))
      .orderBy(workingHours.dayOfWeek);

    const mediaList = await db
      .select()
      .from(media)
      .where(and(eq(media.entityType, "venue"), eq(media.entityId, venue.id)))
      .orderBy(media.sortOrder);

    const now = new Date();
    const venueEvents = await db
      .select({
        event: events,
        categorySlug: categories.slug,
        categoryLabel: categories.label,
      })
      .from(events)
      .innerJoin(categories, eq(events.categoryId, categories.id))
      .where(
        and(
          eq(events.venueId, venue.id),
          eq(events.status, "approved"),
          gte(events.endsAt, now),
        ),
      )
      .orderBy(events.startsAt);

    return {
      ...venue,
      openNow: isVenueOpenAt(hours, now),
      hours,
      media: mediaList,
      events: venueEvents.map(({ event, categorySlug, categoryLabel }) => ({
        ...event,
        startsAt: new Date(event.startsAt).toISOString(),
        endsAt: new Date(event.endsAt).toISOString(),
        categorySlug,
        categoryLabel,
      })),
    };
  } catch (error) {
    console.error("Failed to fetch venue by slug:", error);
    throw new Error("Не удалось загрузить карточку заведения", { cause: error });
  }
}

export async function getPublicEventBySlug(slug: string) {
  try {
    const now = new Date();
    const rows = await db
      .select({
        event: events,
        categorySlug: categories.slug,
        categoryLabel: categories.label,
        venue: venues,
        partnerStatus: partners.status,
      })
      .from(events)
      .innerJoin(categories, eq(events.categoryId, categories.id))
      .innerJoin(venues, eq(events.venueId, venues.id))
      .innerJoin(partners, eq(venues.partnerId, partners.id))
      .where(
        and(
          eq(events.slug, slug),
          eq(events.status, "approved"),
          eq(venues.status, "approved"),
          eq(partners.status, "active"),
        ),
      )
      .limit(1);

    if (!rows[0]) return null;
    const { event, categorySlug, categoryLabel, venue } = rows[0];

    const hours = await db
      .select()
      .from(workingHours)
      .where(eq(workingHours.venueId, venue.id))
      .orderBy(workingHours.dayOfWeek);

    const eventMedia = await db
      .select()
      .from(media)
      .where(and(eq(media.entityType, "event"), eq(media.entityId, event.id)))
      .orderBy(media.sortOrder);

    const venueMedia = await db
      .select()
      .from(media)
      .where(and(eq(media.entityType, "venue"), eq(media.entityId, venue.id)))
      .orderBy(media.sortOrder);

    return {
      event: {
        ...event,
        startsAt: new Date(event.startsAt).toISOString(),
        endsAt: new Date(event.endsAt).toISOString(),
        categorySlug,
        categoryLabel,
        isExpired: new Date(event.endsAt).getTime() <= now.getTime(),
        media: eventMedia,
      },
      venue: {
        ...venue,
        openNow: isVenueOpenAt(hours, now),
        hours,
        media: venueMedia,
      },
    };
  } catch (error) {
    console.error("Failed to fetch event by slug:", error);
    throw new Error("Не удалось загрузить страницу мероприятия", {
      cause: error,
    });
  }
}

export async function recordAnalytics(
  eventType:
    | "venue_view"
    | "event_view"
    | "favorite_add"
    | "call_click"
    | "route_click"
    | "qr_issued"
    | "visit_confirmed"
    | "booking_created",
  payload: {
    venueId?: number | null;
    eventId?: number | null;
    categoryId?: number | null;
    userId?: number | null;
    source?: string;
  },
) {
  try {
    await db.insert(analyticsEvents).values({
      eventType,
      venueId: payload.venueId ?? null,
      eventId: payload.eventId ?? null,
      categoryId: payload.categoryId ?? null,
      userId: payload.userId ?? null,
      source: payload.source ?? "web",
    });
  } catch (error) {
    console.error("Analytics write failed:", error);
  }
}

export async function getUserCabinet(ctx: AuthUserContext) {
  try {
    const userFavs = await db
      .select()
      .from(favorites)
      .where(eq(favorites.userId, ctx.user.id))
      .orderBy(desc(favorites.createdAt));

    const favVenueIds = userFavs
      .filter((f) => f.entityType === "venue")
      .map((f) => f.entityId);
    const favEventIds = userFavs
      .filter((f) => f.entityType === "event")
      .map((f) => f.entityId);

    const favVenues = favVenueIds.length
      ? await db.select().from(venues).where(inArray(venues.id, favVenueIds))
      : [];
    const favEvents = favEventIds.length
      ? await db.select().from(events).where(inArray(events.id, favEventIds))
      : [];

    const passes = await db
      .select({
        pass: qrPasses,
        venueName: venues.name,
        venueSlug: venues.slug,
        venueAddress: venues.address,
        eventName: events.name,
        eventSlug: events.slug,
      })
      .from(qrPasses)
      .innerJoin(venues, eq(qrPasses.venueId, venues.id))
      .leftJoin(events, eq(qrPasses.eventId, events.id))
      .where(eq(qrPasses.userId, ctx.user.id))
      .orderBy(desc(qrPasses.createdAt));

    const passesWithQr = await Promise.all(
      passes.map(async (row) => {
        const qrSvg =
          row.pass.status === "active"
            ? await QRCode.toString(row.pass.shortCode, {
                type: "svg",
                margin: 1,
                width: 220,
                color: { dark: "#07090F", light: "#FFFFFF" },
              })
            : "";
        return {
          ...row.pass,
          expiresAt: new Date(row.pass.expiresAt).toISOString(),
          usedAt: row.pass.usedAt ? new Date(row.pass.usedAt).toISOString() : null,
          venueName: row.venueName,
          venueSlug: row.venueSlug,
          venueAddress: row.venueAddress,
          eventName: row.eventName,
          eventSlug: row.eventSlug,
          qrSvg,
        };
      }),
    );

    const userVisits = await db
      .select({
        visit: visits,
        venueName: venues.name,
        venueSlug: venues.slug,
        eventName: events.name,
      })
      .from(visits)
      .innerJoin(venues, eq(visits.venueId, venues.id))
      .leftJoin(events, eq(visits.eventId, events.id))
      .where(eq(visits.userId, ctx.user.id))
      .orderBy(desc(visits.verifiedAt));

    const userBookings = await db
      .select({
        booking: bookings,
        venueName: venues.name,
        venueSlug: venues.slug,
        eventName: events.name,
      })
      .from(bookings)
      .innerJoin(venues, eq(bookings.venueId, venues.id))
      .leftJoin(events, eq(bookings.eventId, events.id))
      .where(eq(bookings.userId, ctx.user.id))
      .orderBy(desc(bookings.createdAt));

    const userNotifications = await db
      .select()
      .from(notifications)
      .where(
        sql`${notifications.userId} = ${ctx.user.id} OR ${notifications.targetRole} = 'all'`,
      )
      .orderBy(desc(notifications.createdAt))
      .limit(30);

    const adminCountRes = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(eq(roles.slug, "admin"));

    return {
      user: ctx.user,
      roles: ctx.roles,
      isAdmin: ctx.isAdmin,
      canClaimInitialAdmin: (adminCountRes[0]?.count ?? 0) === 0,
      employee: ctx.employee,
      favorites: {
        items: userFavs,
        venues: favVenues,
        events: favEvents,
      },
      qrPasses: passesWithQr,
      visits: userVisits.map((v) => ({
        ...v.visit,
        verifiedAt: new Date(v.visit.verifiedAt).toISOString(),
        venueName: v.venueName,
        venueSlug: v.venueSlug,
        eventName: v.eventName,
      })),
      bookings: userBookings.map((b) => ({
        ...b.booking,
        visitAt: new Date(b.booking.visitAt).toISOString(),
        alternativeAt: b.booking.alternativeAt
          ? new Date(b.booking.alternativeAt).toISOString()
          : null,
        venueName: b.venueName,
        venueSlug: b.venueSlug,
        eventName: b.eventName,
      })),
      notifications: userNotifications,
    };
  } catch (error) {
    console.error("Failed to load user cabinet:", error);
    throw new Error("Не удалось загрузить личный кабинет", { cause: error });
  }
}

export async function issueQrPass(
  ctx: AuthUserContext,
  venueId: number,
  eventId?: number,
) {
  try {
    const venueRows = await db
      .select()
      .from(venues)
      .where(and(eq(venues.id, venueId), eq(venues.status, "approved")))
      .limit(1);
    if (!venueRows[0]) throw new ApiError(404, "Заведение не найдено");

    let eventRow: typeof events.$inferSelect | undefined;
    if (eventId) {
      const evRows = await db
        .select()
        .from(events)
        .where(
          and(
            eq(events.id, eventId),
            eq(events.venueId, venueId),
            eq(events.status, "approved"),
          ),
        )
        .limit(1);
      if (!evRows[0]) throw new ApiError(404, "Мероприятие не найдено");
      if (new Date(evRows[0].endsAt).getTime() <= Date.now()) {
        throw new ApiError(400, "Мероприятие уже завершилось");
      }
      eventRow = evRows[0];
    }

    // Reuse an active pass if user already holds one for this venue/event
    const existing = await db
      .select()
      .from(qrPasses)
      .where(
        and(
          eq(qrPasses.userId, ctx.user.id),
          eq(qrPasses.venueId, venueId),
          eventId ? eq(qrPasses.eventId, eventId) : sql`${qrPasses.eventId} IS NULL`,
          eq(qrPasses.status, "active"),
          gte(qrPasses.expiresAt, new Date()),
        ),
      )
      .limit(1);

    if (existing[0]) {
      const qrSvg = await QRCode.toString(existing[0].shortCode, {
        type: "svg",
        margin: 1,
        width: 240,
        color: { dark: "#07090F", light: "#FFFFFF" },
      });
      return {
        ...existing[0],
        expiresAt: new Date(existing[0].expiresAt).toISOString(),
        qrSvg,
      };
    }

    const secret = randomBytes(20).toString("hex");
    const shortCode = `TS-${randomBytes(4).toString("hex").toUpperCase()}`;
    const codeHash = sha256(shortCode);
    const expiresAt = eventRow
      ? new Date(new Date(eventRow.endsAt).getTime() + 2 * 3600000)
      : new Date(Date.now() + 24 * 3600000);

    const [created] = await db
      .insert(qrPasses)
      .values({
        userId: ctx.user.id,
        venueId,
        eventId: eventId ?? null,
        codeHash: `${codeHash}:${secret.slice(0, 8)}`,
        shortCode,
        status: "active",
        expiresAt,
      })
      .returning();

    await recordAnalytics("qr_issued", {
      venueId,
      eventId: eventId ?? null,
      categoryId: eventRow?.categoryId ?? null,
      userId: ctx.user.id,
    });

    const qrSvg = await QRCode.toString(created.shortCode, {
      type: "svg",
      margin: 1,
      width: 240,
      color: { dark: "#07090F", light: "#FFFFFF" },
    });

    return {
      ...created,
      expiresAt: new Date(created.expiresAt).toISOString(),
      qrSvg,
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error("Failed to issue QR pass:", error);
    throw new Error("Не удалось сформировать QR-код", { cause: error });
  }
}

export async function verifyAndConsumeQrPass(
  emp: NonNullable<AuthUserContext["employee"]>,
  verifierUserId: number,
  rawInput: string,
) {
  const normalized = rawInput.trim().toUpperCase();
  if (!normalized || normalized.length < 4) {
    throw new ApiError(400, "Введите или отсканируйте корректный QR-код");
  }

  try {
    return await db.transaction(async (tx) => {
      const passRows = await tx
        .select()
        .from(qrPasses)
        .where(eq(qrPasses.shortCode, normalized))
        .for("update");

      const pass = passRows[0];
      if (!pass) {
        throw new ApiError(404, "QR-код не найден в системе TuSochi");
      }
      if (pass.venueId !== emp.venueId) {
        throw new ApiError(
          403,
          "Этот QR-код выдан для другого заведения",
        );
      }
      if (pass.status === "used") {
        throw new ApiError(
          409,
          "Повторное использование невозможно: QR-код уже был активирован",
        );
      }
      if (
        pass.status !== "active" ||
        new Date(pass.expiresAt).getTime() <= Date.now()
      ) {
        await tx
          .update(qrPasses)
          .set({ status: "expired" })
          .where(eq(qrPasses.id, pass.id));
        throw new ApiError(400, "Срок действия QR-кода истёк");
      }

      const now = new Date();
      await tx
        .update(qrPasses)
        .set({ status: "used", usedAt: now })
        .where(eq(qrPasses.id, pass.id));

      const [visit] = await tx
        .insert(visits)
        .values({
          qrPassId: pass.id,
          userId: pass.userId,
          venueId: pass.venueId,
          eventId: pass.eventId,
          verifiedByEmployeeId: emp.id,
          verifiedByUserId: verifierUserId,
          verifiedAt: now,
        })
        .returning();

      await tx.insert(analyticsEvents).values({
        eventType: "visit_confirmed",
        venueId: pass.venueId,
        eventId: pass.eventId,
        userId: pass.userId,
        source: "business_scanner",
      });

      const guestRows = await tx
        .select({ displayName: users.displayName, email: users.email })
        .from(users)
        .where(eq(users.id, pass.userId))
        .limit(1);

      const eventRows = pass.eventId
        ? await tx
            .select({ name: events.name })
            .from(events)
            .where(eq(events.id, pass.eventId))
            .limit(1)
        : [];

      await tx.insert(notifications).values({
        userId: pass.userId,
        targetRole: "user",
        title: "Посещение подтверждено",
        body: eventRows[0]
          ? `Добро пожаловать на «${eventRows[0].name}»!`
          : "Ваш визит по QR-коду успешно зафиксирован.",
        kind: "qr",
        entityType: "visit",
        entityId: visit.id,
      });

      return {
        visitId: visit.id,
        shortCode: pass.shortCode,
        verifiedAt: now.toISOString(),
        guestName: guestRows[0]?.displayName || "Гость TuSochi",
        eventName: eventRows[0]?.name || "Посещение заведения",
      };
    });
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error("QR verification failed:", error);
    throw new Error("Ошибка проверки QR-кода", { cause: error });
  }
}

export async function createTableBooking(
  ctx: AuthUserContext,
  idempotencyKey: string,
  input: {
    venueId: number;
    eventId?: number;
    visitAt: string;
    guests: number;
    guestName: string;
    guestPhone: string;
    comment?: string;
  },
) {
  if (!/^[\w-]{12,120}$/.test(idempotencyKey)) {
    throw new ApiError(400, "Отсутствует ключ идемпотентности заявки");
  }

  const scopedKey = sha256(`${ctx.user.id}:${idempotencyKey}`);

  try {
    const existing = await db
      .select()
      .from(bookings)
      .where(eq(bookings.idempotencyKey, scopedKey))
      .limit(1);
    if (existing[0]) return existing[0];

    const venueRows = await db
      .select()
      .from(venues)
      .where(and(eq(venues.id, input.venueId), eq(venues.status, "approved")))
      .limit(1);
    const venue = venueRows[0];
    if (!venue) throw new ApiError(404, "Заведение не найдено");
    if (!venue.acceptsBookings) {
      throw new ApiError(400, "Заведение сейчас не принимает заявки на столики");
    }
    if (input.guests < 1 || input.guests > venue.maxGuests) {
      throw new ApiError(400, `Допустимо от 1 до ${venue.maxGuests} гостей`);
    }

    const visitDate = new Date(input.visitAt);
    if (Number.isNaN(visitDate.getTime())) {
      throw new ApiError(400, "Некорректная дата и время визита");
    }
    const minMs = Date.now() + 15 * 60000;
    const maxMs = Date.now() + 30 * 86400000;
    if (visitDate.getTime() < minMs || visitDate.getTime() > maxMs) {
      throw new ApiError(400, "Выберите время от 15 минут до 30 дней вперёд");
    }

    const hours = await db
      .select()
      .from(workingHours)
      .where(eq(workingHours.venueId, venue.id));
    if (!isVenueOpenAt(hours, visitDate)) {
      throw new ApiError(400, "Заведение закрыто в выбранное время");
    }

    const historyEntry: BookingHistoryEntry = {
      status: "pending",
      at: new Date().toISOString(),
      actor: "guest",
      reason: "Заявка на бронирование отправлена",
    };

    const [created] = await db
      .insert(bookings)
      .values({
        venueId: venue.id,
        eventId: input.eventId ?? null,
        userId: ctx.user.id,
        idempotencyKey: scopedKey,
        visitAt: visitDate,
        guests: input.guests,
        guestName: input.guestName,
        guestPhone: input.guestPhone,
        comment: input.comment ?? "",
        status: "pending",
        history: [historyEntry],
      })
      .returning();

    await recordAnalytics("booking_created", {
      venueId: venue.id,
      eventId: input.eventId ?? null,
      userId: ctx.user.id,
    });

    await db.insert(notifications).values({
      userId: ctx.user.id,
      targetRole: "user",
      title: `Заявка в «${venue.name}» отправлена`,
      body: "Бронирование станет действительным после подтверждения сотрудником заведения.",
      kind: "booking",
      entityType: "booking",
      entityId: created.id,
    });

    return created;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error("Failed to create booking:", error);
    throw new Error("Не удалось создать заявку на бронирование", {
      cause: error,
    });
  }
}

const BOOKING_TRANSITIONS: Record<
  string,
  { role: "guest" | "partner"; from: string[]; to: string; defaultReason: string }
> = {
  confirm: {
    role: "partner",
    from: ["pending"],
    to: "confirmed",
    defaultReason: "Заведение подтвердило бронирование",
  },
  decline: {
    role: "partner",
    from: ["pending", "alternative_proposed"],
    to: "declined",
    defaultReason: "Заведение отклонило заявку",
  },
  alternative: {
    role: "partner",
    from: ["pending"],
    to: "alternative_proposed",
    defaultReason: "Предложено альтернативное время",
  },
  cancel_venue: {
    role: "partner",
    from: ["confirmed"],
    to: "cancelled_by_venue",
    defaultReason: "Отменено заведением",
  },
  complete: {
    role: "partner",
    from: ["confirmed"],
    to: "completed",
    defaultReason: "Посещение по брони состоялось",
  },
  no_show: {
    role: "partner",
    from: ["confirmed"],
    to: "no_show",
    defaultReason: "Гость не пришёл к назначенному времени",
  },
  cancel_guest: {
    role: "guest",
    from: ["pending", "confirmed", "alternative_proposed"],
    to: "cancelled_by_guest",
    defaultReason: "Отменено пользователем",
  },
  accept_alternative: {
    role: "guest",
    from: ["alternative_proposed"],
    to: "pending",
    defaultReason: "Гость согласился на предложенное время",
  },
};

export async function transitionBookingStatus(
  actor: {
    userId: number;
    email: string;
    role: "guest" | "partner";
    venueId?: number;
  },
  bookingId: number,
  action: string,
  reasonInput = "",
  alternativeAt?: string,
) {
  const rule = BOOKING_TRANSITIONS[action];
  if (!rule || rule.role !== actor.role) {
    throw new ApiError(400, "Недопустимое действие со статусом брони");
  }

  try {
    const rows = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, bookingId))
      .limit(1);
    const booking = rows[0];
    if (!booking) throw new ApiError(404, "Заявка не найдена");

    if (actor.role === "guest" && booking.userId !== actor.userId) {
      throw new ApiError(403, "Нет доступа к этой заявке");
    }
    if (actor.role === "partner" && booking.venueId !== actor.venueId) {
      throw new ApiError(403, "Заявка относится к другому заведению");
    }
    if (!rule.from.includes(booking.status)) {
      throw new ApiError(400, "Нельзя выполнить этот переход из текущего статуса");
    }

    let nextVisitAt = booking.visitAt;
    let nextAlternativeAt = booking.alternativeAt;

    if (action === "alternative") {
      if (!alternativeAt) {
        throw new ApiError(400, "Укажите альтернативное время");
      }
      const parsedAlt = new Date(alternativeAt);
      if (Number.isNaN(parsedAlt.getTime())) {
        throw new ApiError(400, "Некорректное альтернативное время");
      }
      nextAlternativeAt = parsedAlt;
    }

    if (action === "accept_alternative") {
      if (!booking.alternativeAt) {
        throw new ApiError(400, "Нет предложенного времени");
      }
      nextVisitAt = booking.alternativeAt;
      nextAlternativeAt = null;
    }

    const reason = reasonInput.trim() || rule.defaultReason;
    const nextHistory: BookingHistoryEntry[] = [
      ...(booking.history ?? []),
      {
        status: rule.to,
        at: new Date().toISOString(),
        actor: actor.role,
        reason,
      },
    ];

    const [updated] = await db
      .update(bookings)
      .set({
        status: rule.to,
        visitAt: nextVisitAt,
        alternativeAt: nextAlternativeAt,
        history: nextHistory,
        updatedAt: new Date(),
      })
      .where(eq(bookings.id, bookingId))
      .returning();

    await db.insert(notifications).values({
      userId: booking.userId,
      targetRole: "user",
      title: "Статус бронирования обновлён",
      body: reason,
      kind: "booking",
      entityType: "booking",
      entityId: booking.id,
    });

    await db.insert(auditLogs).values({
      actorUserId: actor.userId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: `booking.${action}`,
      targetType: "booking",
      targetId: String(booking.id),
      reason,
    });

    return updated;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error("Failed to transition booking:", error);
    throw new Error("Не удалось обновить статус бронирования", {
      cause: error,
    });
  }
}

export async function getBusinessDashboard(ctx: AuthUserContext) {
  const emp = ctx.employee;
  if (!emp) {
    throw new ApiError(403, "У вас нет привязанного заведения в TuSochi Business");
  }

  try {
    const [venue] = await db
      .select()
      .from(venues)
      .where(eq(venues.id, emp.venueId))
      .limit(1);
    const [partner] = await db
      .select()
      .from(partners)
      .where(eq(partners.id, emp.partnerId))
      .limit(1);

    if (!venue || !partner) {
      throw new ApiError(404, "Заведение не найдено");
    }

    const hours = await db
      .select()
      .from(workingHours)
      .where(eq(workingHours.venueId, venue.id))
      .orderBy(workingHours.dayOfWeek);

    const venueEvents = await db
      .select({
        event: events,
        categorySlug: categories.slug,
        categoryLabel: categories.label,
      })
      .from(events)
      .innerJoin(categories, eq(events.categoryId, categories.id))
      .where(eq(events.venueId, venue.id))
      .orderBy(desc(events.startsAt));

    const venueMedia = await db
      .select()
      .from(media)
      .where(and(eq(media.entityType, "venue"), eq(media.entityId, venue.id)))
      .orderBy(media.sortOrder);

    const venueBookings = await db
      .select()
      .from(bookings)
      .where(eq(bookings.venueId, venue.id))
      .orderBy(desc(bookings.createdAt));

    const staff = await db
      .select()
      .from(employees)
      .where(eq(employees.venueId, venue.id))
      .orderBy(employees.id);

    const recentVisits = await db
      .select({
        visit: visits,
        guestName: users.displayName,
        eventName: events.name,
      })
      .from(visits)
      .innerJoin(users, eq(visits.userId, users.id))
      .leftJoin(events, eq(visits.eventId, events.id))
      .where(eq(visits.venueId, venue.id))
      .orderBy(desc(visits.verifiedAt))
      .limit(25);

    const [sub] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.partnerId, partner.id))
      .orderBy(desc(subscriptions.createdAt))
      .limit(1);

    const paymentHistory = await db
      .select()
      .from(payments)
      .where(eq(payments.partnerId, partner.id))
      .orderBy(desc(payments.createdAt))
      .limit(10);

    const analyticsSummary = await db
      .select({
        eventType: analyticsEvents.eventType,
        count: sql<number>`count(*)::int`,
      })
      .from(analyticsEvents)
      .where(eq(analyticsEvents.venueId, venue.id))
      .groupBy(analyticsEvents.eventType);

    const statsMap = new Map(
      analyticsSummary.map((row) => [row.eventType, row.count]),
    );

    const views =
      (statsMap.get("venue_view") ?? 0) + (statsMap.get("event_view") ?? 0);
    const confirmedVisits = statsMap.get("visit_confirmed") ?? recentVisits.length;

    const activeCategories = await db
      .select()
      .from(categories)
      .where(eq(categories.isActive, true))
      .orderBy(categories.sortOrder);

    return {
      roleSlug: emp.roleSlug,
      permissions: emp.permissions,
      partner,
      venue,
      hours,
      media: venueMedia,
      categories: activeCategories,
      events: venueEvents.map(({ event, categorySlug, categoryLabel }) => ({
        ...event,
        startsAt: new Date(event.startsAt).toISOString(),
        endsAt: new Date(event.endsAt).toISOString(),
        categorySlug,
        categoryLabel,
      })),
      bookings: venueBookings.map((b) => ({
        ...b,
        visitAt: new Date(b.visitAt).toISOString(),
        alternativeAt: b.alternativeAt
          ? new Date(b.alternativeAt).toISOString()
          : null,
      })),
      employees: staff,
      visits: recentVisits.map((v) => ({
        ...v.visit,
        verifiedAt: new Date(v.visit.verifiedAt).toISOString(),
        guestName: v.guestName,
        eventName: v.eventName ?? "Визит в заведение",
      })),
      subscription: sub ?? {
        plan: "free",
        priceRub: 0,
        status: "active",
      },
      payments: paymentHistory,
      analytics: {
        venueViews: statsMap.get("venue_view") ?? 0,
        eventViews: statsMap.get("event_view") ?? 0,
        favorites: statsMap.get("favorite_add") ?? 0,
        calls: statsMap.get("call_click") ?? 0,
        routes: statsMap.get("route_click") ?? 0,
        qrIssued: statsMap.get("qr_issued") ?? 0,
        visitsConfirmed: confirmedVisits,
        bookingsTotal: venueBookings.length,
        bookingsConfirmed: venueBookings.filter((b) => b.status === "confirmed")
          .length,
        conversionPercent:
          views > 0 ? Math.round((confirmedVisits / views) * 1000) / 10 : 0,
      },
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error("Failed to fetch business dashboard:", error);
    throw new Error("Не удалось загрузить кабинет заведения", { cause: error });
  }
}

export async function getAdminDashboard() {
  try {
    const [
      allVenues,
      allEvents,
      allApplications,
      allComplaints,
      allCategories,
      allCities,
      allAds,
      allUsers,
      allPartners,
      recentAudit,
      recentVisits,
      analyticsSummary,
      bookingCount,
    ] = await Promise.all([
      db.select().from(venues).orderBy(desc(venues.updatedAt)),
      db
        .select({
          event: events,
          venueName: venues.name,
          categoryLabel: categories.label,
        })
        .from(events)
        .innerJoin(venues, eq(events.venueId, venues.id))
        .innerJoin(categories, eq(events.categoryId, categories.id))
        .orderBy(desc(events.createdAt)),
      db
        .select()
        .from(partnerApplications)
        .orderBy(desc(partnerApplications.createdAt)),
      db.select().from(complaints).orderBy(desc(complaints.createdAt)),
      db.select().from(categories).orderBy(categories.sortOrder),
      db.select().from(cities).orderBy(cities.id),
      db.select().from(adPlacements).orderBy(desc(adPlacements.priority)),
      db.select().from(users).orderBy(desc(users.createdAt)).limit(50),
      db.select().from(partners).orderBy(partners.id),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(60),
      db
        .select({
          visit: visits,
          venueName: venues.name,
          guestEmail: users.email,
        })
        .from(visits)
        .innerJoin(venues, eq(visits.venueId, venues.id))
        .innerJoin(users, eq(visits.userId, users.id))
        .orderBy(desc(visits.verifiedAt))
        .limit(30),
      db
        .select({
          eventType: analyticsEvents.eventType,
          count: sql<number>`count(*)::int`,
        })
        .from(analyticsEvents)
        .groupBy(analyticsEvents.eventType),
      db.select({ count: sql<number>`count(*)::int` }).from(bookings),
    ]);

    const statsMap = new Map(
      analyticsSummary.map((row) => [row.eventType, row.count]),
    );

    const activeSubs = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.plan, "pro"));

    return {
      stats: {
        users: allUsers.length,
        partners: allPartners.length,
        venues: allVenues.length,
        events: allEvents.length,
        pendingApplications: allApplications.filter(
          (a) => a.status === "pending",
        ).length,
        pendingModeration:
          allVenues.filter((v) => v.status === "pending_review").length +
          allEvents.filter((e) => e.event.status === "pending_review").length,
        openComplaints: allComplaints.filter((c) => c.status === "open").length,
        qrIssued: statsMap.get("qr_issued") ?? 0,
        visitsConfirmed: statsMap.get("visit_confirmed") ?? recentVisits.length,
        bookingsTotal: bookingCount[0]?.count ?? 0,
        proSubscriptions: activeSubs.length,
      },
      venues: allVenues,
      events: allEvents.map((e) => ({
        ...e.event,
        startsAt: new Date(e.event.startsAt).toISOString(),
        endsAt: new Date(e.event.endsAt).toISOString(),
        venueName: e.venueName,
        categoryLabel: e.categoryLabel,
      })),
      applications: allApplications,
      complaints: allComplaints,
      categories: allCategories,
      cities: allCities,
      ads: allAds,
      users: allUsers,
      partners: allPartners,
      visits: recentVisits.map((v) => ({
        ...v.visit,
        verifiedAt: new Date(v.visit.verifiedAt).toISOString(),
        venueName: v.venueName,
        guestEmail: v.guestEmail,
      })),
      auditLogs: recentAudit,
    };
  } catch (error) {
    console.error("Failed to fetch admin dashboard:", error);
    throw new Error("Не удалось загрузить административную панель", {
      cause: error,
    });
  }
}
