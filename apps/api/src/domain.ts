import { createHash, randomBytes, randomUUID } from "node:crypto";
import {
  categories,
  bookingInputSchema,
  assertVisit,
  transitionBooking,
  transitionPublication,
  venueEditSchema,
  eventEditSchema,
  moderationSchema,
  actionInputSchema,
  visibleEvents,
  type Filters,
  type BookingAction,
  type Role,
  type Venue,
  type Event,
} from "@tusochi/shared";
import { Store, type Session, type State } from "./database/store";
export class DomainError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const now = () => new Date().toISOString();
const publicVenues = (s: State) =>
  s.venues.filter((v) => v.status === "approved");
export class Domain {
  constructor(
    public store: Store,
    private partnerKey: string,
    private adminKey: string,
  ) {}
  async createSession(role: Role, secret?: string) {
    if (
      role !== "guest" &&
      (!secret ||
        hash(secret) !==
          hash(role === "partner" ? this.partnerKey : this.adminKey))
    )
      throw new DomainError(401, "Неверный ключ входа");
    const token = randomBytes(32).toString("hex"),
      userId = randomUUID();
    const session: Session = {
      id: hash(token),
      userId,
      role,
      venueId: role === "partner" ? "venue-1" : undefined,
      expiresAt: new Date(
        Date.now() + (role === "guest" ? 30 * 24 : 8) * 3600000,
      ).toISOString(),
    };
    await this.store.transaction((s) => {
      s.sessions.push(session);
      s.users.push({ id: userId, is_demo: true });
    });
    return {
      token,
      role,
      venueId: session.venueId,
      expiresAt: session.expiresAt,
    };
  }
  async auth(authorization: string | undefined, role?: Role): Promise<Session> {
    const token = authorization?.startsWith("Bearer ")
      ? authorization.slice(7)
      : "";
    if (!token) throw new DomainError(401, "Войдите, чтобы продолжить");
    const session = await this.store.transaction((s) =>
      s.sessions.find((x) => x.id === hash(token)),
    );
    if (!session || Date.parse(session.expiresAt) <= Date.now())
      throw new DomainError(401, "Сессия истекла. Войдите заново");
    if (role && session.role !== role)
      throw new DomainError(403, "Недостаточно прав");
    return session;
  }
  catalog(filters: Filters = {}) {
    return this.store.transaction((s) => ({
      venues: publicVenues(s).filter(
        (v) => !filters.district || v.district === filters.district,
      ),
      events: visibleEvents(s.events, s.venues, filters),
      categories,
      generatedAt: now(),
    }));
  }
  async createBooking(session: Session, key: string, input: unknown) {
    if (session.role !== "guest")
      throw new DomainError(403, "Заявку отправляет гость");
    if (!/^[\w-]{16,100}$/.test(key))
      throw new DomainError(400, "Нужен корректный Idempotency-Key");
    const data = bookingInputSchema.parse(input),
      fingerprint = hash(JSON.stringify(data));
    return this.store.transaction((s) => {
      const scopedKey = hash(`${session.userId}:${key}`),
        existing = s.idempotency.find((x) => x.id === scopedKey);
      if (existing) {
        if (existing.fingerprint !== fingerprint)
          throw new DomainError(409, "Ключ уже использован для другой заявки");
        return s.bookings.find((x) => x.id === existing.bookingId)!;
      }
      const venue = s.venues.find((v) => v.id === data.venueId);
      if (!venue) throw new DomainError(404, "Заведение не найдено");
      assertVisit(
        venue,
        s.events.find((e) => e.id === data.eventId),
        data,
      );
      if (
        s.bookings.filter(
          (b) =>
            b.guestId === session.userId &&
            Date.parse(b.createdAt) > Date.now() - 3600000,
        ).length >= 10
      )
        throw new DomainError(429, "Не более 10 тестовых заявок в час");
      const booking = {
        ...data,
        id: randomUUID(),
        guestId: session.userId,
        status: "pending" as const,
        createdAt: now(),
        is_demo: true as const,
        history: [
          {
            status: "pending" as const,
            at: now(),
            actor: "guest",
            reason: "Заявка отправлена",
          },
        ],
      };
      s.bookings.push(booking);
      s.idempotency.push({
        id: scopedKey,
        fingerprint,
        bookingId: booking.id,
        guestId: session.userId,
      });
      this.audit(s, session, "booking.created", booking.id, "Демо-заявка");
      this.outbox(s, booking.id, booking.status);
      return booking;
    });
  }
  bookings(session: Session) {
    return this.store.transaction((s) =>
      s.bookings
        .filter((b) =>
          session.role === "guest"
            ? b.guestId === session.userId
            : session.role === "partner"
              ? b.venueId === session.venueId
              : true,
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    );
  }
  changeBooking(
    session: Session,
    id: string,
    action: BookingAction,
    input: unknown,
  ) {
    const data = actionInputSchema.parse(input);
    return this.store.transaction((s) => {
      const booking = s.bookings.find((b) => b.id === id);
      if (!booking) throw new DomainError(404, "Заявка не найдена");
      if (
        session.role === "admin" ||
        (session.role === "guest" && booking.guestId !== session.userId) ||
        (session.role === "partner" && booking.venueId !== session.venueId)
      )
        throw new DomainError(403, "Эта заявка недоступна");
      const next = transitionBooking(booking.status, action, session.role);
      if (
        ["decline", "cancel_venue", "alternative"].includes(action) &&
        !data.reason.trim()
      )
        throw new DomainError(400, "Укажите причину ответа");
      if (
        ["complete", "no_show"].includes(action) &&
        Date.parse(booking.visitAt) > Date.now()
      )
        throw new DomainError(400, "Время визита ещё не наступило");
      const venue = s.venues.find((v) => v.id === booking.venueId)!;
      if (action === "alternative") {
        if (!data.alternativeAt)
          throw new DomainError(400, "Укажите альтернативное время");
        assertVisit(
          venue,
          s.events.find((e) => e.id === booking.eventId),
          { ...booking, visitAt: data.alternativeAt },
        );
        booking.alternativeAt = data.alternativeAt;
      }
      if (action === "accept_alternative") {
        if (!booking.alternativeAt)
          throw new DomainError(400, "Нет предложенного времени");
        assertVisit(
          venue,
          s.events.find((e) => e.id === booking.eventId),
          { ...booking, visitAt: booking.alternativeAt },
        );
        booking.visitAt = booking.alternativeAt;
        delete booking.alternativeAt;
      }
      if (action === "confirm")
        assertVisit(
          venue,
          s.events.find((e) => e.id === booking.eventId),
          booking,
          new Date(Date.now() - 15 * 60000),
        );
      booking.status = next;
      booking.history.push({
        status: next,
        at: now(),
        actor: session.role,
        reason:
          data.reason ||
          (
            {
              accept_alternative: "Гость согласился; ожидается подтверждение",
              cancel_guest: "Гость отменил заявку",
              confirm: "Сотрудник подтвердил заявку",
            } as Record<string, string>
          )[action] ||
          "Статус обновлён",
      });
      this.audit(s, session, `booking.${action}`, id, data.reason);
      this.outbox(s, id, next);
      return booking;
    });
  }
  deleteGuest(session: Session) {
    return this.store.transaction((s) => {
      const ids = s.bookings
        .filter((b) => b.guestId === session.userId)
        .map((b) => b.id);
      s.bookings = s.bookings.filter((b) => !ids.includes(b.id));
      s.outbox = s.outbox.filter((x) => !ids.includes(x.bookingId));
      s.idempotency = s.idempotency.filter((x) => x.guestId !== session.userId);
      s.sessions = s.sessions.filter((x) => x.userId !== session.userId);
      s.users = s.users.filter((x) => x.id !== session.userId);
      return { deleted: true };
    });
  }
  partnerData(session: Session) {
    return this.store.transaction((s) => ({
      venue: s.venues.find((v) => v.id === session.venueId),
      events: s.events.filter((e) => e.venueId === session.venueId),
      bookings: s.bookings
        .filter((b) => b.venueId === session.venueId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      stats: {
        requests: s.bookings.filter((b) => b.venueId === session.venueId)
          .length,
        confirmed: s.bookings.filter(
          (b) => b.venueId === session.venueId && b.status === "confirmed",
        ).length,
      },
    }));
  }
  editVenue(session: Session, id: string, input: unknown) {
    const data = venueEditSchema.parse(input);
    return this.store.transaction((s) => {
      const venue = s.venues.find((v) => v.id === id);
      if (!venue) throw new DomainError(404, "Заведение не найдено");
      if (
        session.role === "guest" ||
        (session.role === "partner" && session.venueId !== id)
      )
        throw new DomainError(403, "Чужое заведение");
      if (!data.name.startsWith("Демо"))
        throw new DomainError(400, "Название должно начинаться с «Демо»");
      Object.assign(venue, data, {
        status:
          venue.status === "pending_review"
            ? venue.status
            : transitionPublication(venue.status, "pending_review"),
        checkedAt: now(),
      });
      this.audit(s, session, "venue.updated", id, "Отправлено на модерацию");
      return venue;
    });
  }
  editEvent(session: Session, id: string | undefined, input: unknown) {
    const data = eventEditSchema.parse(input);
    return this.store.transaction((s) => {
      let event = s.events.find((e) => e.id === id);
      if (
        session.role !== "partner" ||
        (event && event.venueId !== session.venueId)
      )
        throw new DomainError(403, "Недостаточно прав");
      if (id && !event) throw new DomainError(404, "Событие не найдено");
      if (!data.name.startsWith("Демо"))
        throw new DomainError(400, "Название должно начинаться с «Демо»");
      if (!categories.some((c) => c.id === data.category))
        throw new DomainError(400, "Неизвестная категория");
      if (event)
        Object.assign(event, data, {
          status:
            event.status === "pending_review"
              ? event.status
              : transitionPublication(event.status, "pending_review"),
        });
      else {
        const eventId = randomUUID();
        event = {
          ...data,
          id: eventId,
          slug: `demo-${eventId}`,
          venueId: session.venueId!,
          ageLabel: "18+",
          status: "pending_review",
          is_demo: true,
          artwork: 0,
        };
        s.events.push(event);
      }
      this.audit(
        s,
        session,
        "event.updated",
        event.id,
        "Отправлено на модерацию",
      );
      return event;
    });
  }
  adminData() {
    return this.store.transaction((s) => ({
      venues: s.venues,
      events: s.events,
      audit: s.audit.slice(-100).reverse(),
      stats: {
        venues: s.venues.length,
        events: s.events.length,
        bookings: s.bookings.length,
        pending: s.bookings.filter((b) => b.status === "pending").length,
      },
    }));
  }
  moderate(
    session: Session,
    kind: "venues" | "events",
    id: string,
    input: unknown,
  ) {
    const data = moderationSchema.parse(input);
    return this.store.transaction((s) => {
      if (session.role !== "admin")
        throw new DomainError(403, "Нужны права администратора");
      const item = s[kind].find((i) => i.id === id);
      if (!item) throw new DomainError(404, "Карточка не найдена");
      if (data.status === "approved" && !item.contentConsent)
        throw new DomainError(400, "Не получено согласие на публикацию");
      item.status = transitionPublication(item.status, data.status);
      this.audit(s, session, `${kind}.moderated`, id, data.reason);
      return item;
    });
  }
  addVenue(session: Session, input: unknown) {
    const data = venueEditSchema.parse(input);
    return this.store.transaction((s) => {
      if (session.role !== "admin")
        throw new DomainError(403, "Нужны права администратора");
      if (!data.name.startsWith("Демо"))
        throw new DomainError(400, "Только демо-название");
      const id = randomUUID();
      const venue: Venue = {
        ...s.venues[0],
        photos: [],
        ...data,
        id,
        slug: `demo-${id}`,
        status: "pending_review",
        is_demo: true,
        checkedAt: now(),
      };
      s.venues.push(venue);
      this.audit(s, session, "venue.created", id, "Подключение демо-партнёра");
      return venue;
    });
  }
  private audit(
    s: State,
    session: Session,
    action: string,
    target: string,
    reason: string,
  ) {
    s.audit.push({
      id: randomUUID(),
      actor: `${session.role}:${session.userId.slice(0, 8)}`,
      action,
      target,
      reason,
      at: now(),
    });
  }
  private outbox(s: State, bookingId: string, status: string) {
    s.outbox.push({ id: randomUUID(), bookingId, status, at: now() });
  }
}
export type { Event };
