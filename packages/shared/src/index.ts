import { z } from "zod";
export const TIME_ZONE = "Europe/Moscow";
export const DEMO_NAME = "Демо-гость";
export const DEMO_PHONE = "+70000000000";
export const publicationStatuses = [
  "draft",
  "pending_review",
  "changes_requested",
  "approved",
  "rejected",
  "hidden",
  "expired",
] as const;
export const bookingStatuses = [
  "pending",
  "confirmed",
  "declined",
  "alternative_proposed",
  "cancelled_by_guest",
  "cancelled_by_venue",
  "completed",
  "no_show",
] as const;
export const statusLabels: Record<BookingStatus, string> = {
  pending: "Ожидает подтверждения",
  confirmed: "Забронировано",
  declined: "Заведение отказало",
  alternative_proposed: "Предложено другое время",
  cancelled_by_guest: "Вы отменили заявку",
  cancelled_by_venue: "Отменено заведением",
  completed: "Посещение состоялось",
  no_show: "Неявка",
};
export const publicationLabels: Record<PublicationStatus, string> = {
  draft: "Черновик",
  pending_review: "На проверке",
  changes_requested: "Нужны изменения",
  approved: "Опубликовано",
  rejected: "Отклонено",
  hidden: "Скрыто",
  expired: "Истекло",
};
export const categories = [
  { id: "party", label: "Вечеринки" },
  { id: "live", label: "Концерты" },
  { id: "dj", label: "DJ-сеты" },
  { id: "karaoke", label: "Караоке" },
  { id: "show", label: "Шоу" },
  { id: "festival", label: "Фестивали" },
  { id: "food", label: "Гастро" },
];
export const districts = [
  "Центральный",
  "Хостинский",
  "Адлерский",
  "Лазаревский",
];
const iso = z.string().datetime({ offset: true });
export const hoursSchema = z.object({
  day: z.number().int().min(0).max(6),
  open: z.number().int().min(0).max(1439),
  close: z.number().int().min(0).max(1440),
});
export const MAX_PHOTO_LENGTH = 128000;
const photoSchema = z
  .string()
  .max(MAX_PHOTO_LENGTH)
  .regex(
    /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/,
    "Некорректное фото JPEG",
  );
export const venueSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  photos: z.array(photoSchema).max(1).optional(),
  kind: z.string(),
  district: z.string(),
  address: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  description: z.string(),
  phone: z.literal(DEMO_PHONE),
  status: z.enum(publicationStatuses),
  is_demo: z.literal(true),
  acceptsBookings: z.boolean(),
  maxGuests: z.number().int().positive(),
  rules: z.string(),
  hours: z.array(hoursSchema),
  checkedAt: iso,
  contentConsent: z.boolean(),
  artwork: z.number().int(),
});
export const eventSchema = z.object({
  photos: z.array(photoSchema).max(4).optional(),
  id: z.string(),
  slug: z.string(),
  venueId: z.string(),
  name: z.string(),
  description: z.string(),
  category: z.string(),
  artist: z.string(),
  startsAt: iso,
  endsAt: iso,
  ageLabel: z.literal("18+"),
  entryInfo: z.string(),
  status: z.enum(publicationStatuses),
  is_demo: z.literal(true),
  artwork: z.number().int(),
  contentConsent: z.boolean(),
});
export const historySchema = z.object({
  status: z.enum(bookingStatuses),
  at: iso,
  actor: z.string(),
  reason: z.string(),
});
export const bookingInputSchema = z.object({
  venueId: z.string().min(1),
  eventId: z.string().optional(),
  visitAt: iso,
  guests: z.number().int().min(1).max(12),
  name: z.literal(DEMO_NAME),
  phone: z.literal(DEMO_PHONE),
  ageConfirmed: z.literal(true),
  rulesAccepted: z.literal(true),
  privacyAccepted: z.literal(true),
  comment: z
    .enum(["", "Тихая зона", "У окна", "Отмечаем праздник"])
    .default(""),
});
export const bookingSchema = bookingInputSchema.extend({
  id: z.string(),
  guestId: z.string(),
  status: z.enum(bookingStatuses),
  createdAt: iso,
  alternativeAt: iso.optional(),
  history: z.array(historySchema),
  is_demo: z.literal(true),
});
export const catalogSchema = z.object({
  venues: z.array(venueSchema),
  events: z.array(eventSchema),
  categories: z.array(z.object({ id: z.string(), label: z.string() })),
  generatedAt: iso,
});
export const bookingListSchema = z.array(bookingSchema);
export type Venue = z.infer<typeof venueSchema>;
export type Event = z.infer<typeof eventSchema>;
export type BookingInput = z.infer<typeof bookingInputSchema>;
export type Booking = z.infer<typeof bookingSchema>;
export type Catalog = z.infer<typeof catalogSchema>;
export type BookingStatus = (typeof bookingStatuses)[number];
export type PublicationStatus = (typeof publicationStatuses)[number];
export type Role = "guest" | "partner" | "admin";
export type BookingAction =
  | "confirm"
  | "decline"
  | "alternative"
  | "accept_alternative"
  | "cancel_guest"
  | "cancel_venue"
  | "complete"
  | "no_show";
export const actionSchema = z.enum([
  "confirm",
  "decline",
  "alternative",
  "accept_alternative",
  "cancel_guest",
  "cancel_venue",
  "complete",
  "no_show",
]);
export const actionInputSchema = z.object({
  reason: z.string().trim().max(300).default(""),
  alternativeAt: iso.optional(),
});
export const eventEditSchema = eventSchema
  .pick({
    name: true,
    description: true,
    category: true,
    photos: true,
    artist: true,
    startsAt: true,
    endsAt: true,
    entryInfo: true,
    contentConsent: true,
  })
  .refine((x) => Date.parse(x.endsAt) > Date.parse(x.startsAt), {
    message: "Окончание должно быть позже начала",
  });
export const venueEditSchema = venueSchema
  .pick({
    photos: true,
    kind: true,
    name: true,
    description: true,
    address: true,
    district: true,
    acceptsBookings: true,
    maxGuests: true,
    rules: true,
    contentConsent: true,
    hours: true,
  })
  .extend({ kind: z.string().trim().min(1).max(80).optional() });
export const moderationSchema = z.object({
  status: z.enum(publicationStatuses),
  reason: z.string().trim().min(3).max(300),
});

// Единственное место, определяющее разрешённые изменения брони.
export function transitionBooking(
  status: BookingStatus,
  action: BookingAction,
  role: Role,
): BookingStatus {
  const rules: Record<
    BookingAction,
    { role: Role; from: BookingStatus[]; to: BookingStatus }
  > = {
    confirm: { role: "partner", from: ["pending"], to: "confirmed" },
    decline: {
      role: "partner",
      from: ["pending", "alternative_proposed"],
      to: "declined",
    },
    alternative: {
      role: "partner",
      from: ["pending"],
      to: "alternative_proposed",
    },
    accept_alternative: {
      role: "guest",
      from: ["alternative_proposed"],
      to: "pending",
    },
    cancel_guest: {
      role: "guest",
      from: ["pending", "confirmed", "alternative_proposed"],
      to: "cancelled_by_guest",
    },
    cancel_venue: {
      role: "partner",
      from: ["confirmed"],
      to: "cancelled_by_venue",
    },
    complete: { role: "partner", from: ["confirmed"], to: "completed" },
    no_show: { role: "partner", from: ["confirmed"], to: "no_show" },
  };
  const rule = rules[action];
  if (!rule || rule.role !== role || !rule.from.includes(status))
    throw new Error("Этот переход статуса недоступен");
  return rule.to;
}
export function transitionPublication(
  from: PublicationStatus,
  to: PublicationStatus,
): PublicationStatus {
  const allowed: Record<PublicationStatus, PublicationStatus[]> = {
    draft: ["pending_review"],
    pending_review: ["approved", "changes_requested", "rejected"],
    changes_requested: ["pending_review"],
    approved: ["hidden", "expired", "pending_review"],
    rejected: ["pending_review"],
    hidden: ["pending_review", "approved"],
    expired: ["pending_review"],
  };
  if (!allowed[from].includes(to))
    throw new Error("Недопустимый переход публикации");
  return to;
}
// Московское время сейчас UTC+3. Intl применяется для форматирования.
export function moscowDate(date: Date = new Date()): string {
  return new Date(date.getTime() + 3 * 3600000).toISOString().slice(0, 10);
}
export function localDateTime(date: string, time: string): string {
  const result = new Date(`${date}T${time}:00+03:00`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
    Number.isNaN(result.getTime()) ||
    moscowDate(result) !== date
  ) {
    throw new Error("Некорректная дата или время");
  }
  return result.toISOString();
}
export function dateLabel(isoDate: string): string {
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: TIME_ZONE,
    day: "numeric",
    month: "long",
  }).format(new Date(isoDate));
}
export function timeLabel(isoDate: string): string {
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(isoDate));
}
export function isOpenNow(
  hours: Venue["hours"],
  now: Date = new Date(),
): boolean {
  const local = new Date(now.getTime() + 3 * 3600000),
    day = local.getUTCDay(),
    minutes = local.getUTCHours() * 60 + local.getUTCMinutes();
  return hours.some((h) =>
    h.open < h.close
      ? h.day === day && minutes >= h.open && minutes < h.close
      : (h.day === day && minutes >= h.open) ||
        (h.day === (day + 6) % 7 && minutes < h.close),
  );
}
export type Filters = {
  q?: string;
  district?: string;
  category?: string;
  date?: string;
  mode?: "now" | "tonight" | "date" | "all";
};
export function visibleEvents(
  events: Event[],
  venues: Venue[],
  filters: Filters = {},
  now: Date = new Date(),
): Event[] {
  const today = moscowDate(now);
  const date = filters.mode === "date" ? (filters.date ?? today) : today;
  const start = Date.parse(
    `${date}T${filters.mode === "tonight" ? "18:00" : "00:00"}:00+03:00`,
  );
  const end = start + (filters.mode === "tonight" ? 12 : 24) * 3600000;
  const morning = start - 12 * 3600000; // 06:00 МСК, конец предыдущего вечернего окна
  return events
    .filter((e) => {
      const startsAt = Date.parse(e.startsAt);
      const endsAt = Date.parse(e.endsAt);
      const venue = venues.find(
        (v) => v.id === e.venueId && v.status === "approved",
      );
      if (!venue || e.status !== "approved" || endsAt <= now.getTime())
        return false;
      if (filters.district && venue.district !== filters.district) return false;
      if (filters.category && e.category !== filters.category) return false;
      if (
        filters.q &&
        !`${e.name} ${venue.name} ${e.artist}`
          .toLocaleLowerCase("ru")
          .includes(filters.q.toLocaleLowerCase("ru"))
      )
        return false;
      if (filters.mode === "now") return startsAt <= now.getTime();
      if (filters.mode === "all" || !filters.mode) return true;
      if (filters.mode === "tonight" && startsAt < morning) return true;
      return startsAt < end && endsAt > start;
    })
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}
export function assertVisit(
  venue: Venue,
  event: Event | undefined,
  input: BookingInput,
  now: Date = new Date(),
): void {
  const when = Date.parse(input.visitAt);
  if (venue.status !== "approved" || !venue.acceptsBookings)
    throw new Error("Заведение сейчас не принимает заявки");
  if (input.guests > venue.maxGuests)
    throw new Error(`Не более ${venue.maxGuests} гостей`);
  if (when < now.getTime() + 15 * 60000 || when > now.getTime() + 30 * 86400000)
    throw new Error("Выберите время от 15 минут до 30 дней вперёд");
  if (!isOpenNow(venue.hours, new Date(when)))
    throw new Error("Заведение закрыто в выбранное время");
  if (
    input.eventId &&
    (!event ||
      event.status !== "approved" ||
      event.venueId !== venue.id ||
      when < Date.parse(event.startsAt) ||
      when >= Date.parse(event.endsAt))
  )
    throw new Error("Время заявки должно попадать в выбранное событие");
}
export const hoursLabel = (h: Venue["hours"][number]) =>
  `${String(Math.floor(h.open / 60)).padStart(2, "0")}:${String(h.open % 60).padStart(2, "0")}–${String(Math.floor(h.close / 60)).padStart(2, "0")}:${String(h.close % 60).padStart(2, "0")}`;
export * from "./seed";
