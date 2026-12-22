export const SOCHI_DISTRICTS = [
  "Центральный",
  "Хостинский",
  "Адлерский",
  "Лазаревский",
] as const;

export type WorkingHourItem = {
  dayOfWeek?: number;
  openMinutes?: number;
  closeMinutes?: number;
  isClosed?: boolean;
  open?: number;
  close?: number;
};

export type MobileVenue = {
  id: string;
  numericId: number;
  slug: string;
  name: string;
  kind: string;
  district: string;
  address: string;
  latitude: number;
  longitude: number;
  description: string;
  phone: string;
  entryInfo: string;
  rules: string;
  acceptsBookings: boolean;
  maxGuests: number;
  coverPhoto: string;
  openNow: boolean;
  distanceKm: number;
  etaAutoMin: number;
  hours: WorkingHourItem[];
};

export type MobileEvent = {
  id: string;
  numericId: number;
  slug: string;
  venueId: string;
  numericVenueId: number;
  categorySlug: string;
  categoryLabel: string;
  name: string;
  description: string;
  artist: string;
  startsAt: string;
  endsAt: string;
  entryInfo: string;
  priceRub: number;
  coverPhoto: string;
  venueName: string;
  venueDistrict: string;
  distanceKm: number;
};

export type MobileCategory = {
  slug: string;
  label: string;
};

export type MobileCatalog = {
  venues: MobileVenue[];
  events: MobileEvent[];
  categories: MobileCategory[];
  sochiDate: string;
};

export type MobileQrPass = {
  id: number;
  shortCode: string;
  status: string;
  expiresAt: string;
  venueName: string;
  venueSlug: string;
  eventName: string | null;
};

export type MobileBooking = {
  id: number;
  venueId: number;
  venueName: string;
  venueSlug: string;
  visitAt: string;
  alternativeAt: string | null;
  guests: number;
  status: string;
  history: { status: string; at: string; actor: string; reason: string }[];
};

export type MobileCabinet = {
  user: { id: number; email: string; displayName: string; phone: string };
  employee: {
    id: number;
    venueId: number;
    roleSlug: string;
    name: string;
  } | null;
  favorites: {
    items: { entityType: "venue" | "event"; entityId: number }[];
  };
  qrPasses: MobileQrPass[];
  bookings: MobileBooking[];
  notifications: { id: number; title: string; body: string }[];
};

export type MobileBusiness = {
  roleSlug: string;
  permissions: string[];
  venue: { id: number; name: string };
  bookings: {
    id: number;
    guestName: string;
    guestPhone: string;
    visitAt: string;
    guests: number;
    status: string;
  }[];
  visits: {
    id: number;
    guestName: string;
    eventName: string;
    verifiedAt: string;
  }[];
};

export const BOOKING_STATUS_LABELS: Record<string, string> = {
  pending: "Ожидает ответа",
  confirmed: "Подтверждена",
  alternative_proposed: "Предложено новое время",
  declined: "Отклонена",
  cancelled_by_guest: "Отменена вами",
  cancelled_by_venue: "Отменена заведением",
  completed: "Посещение состоялось",
  no_show: "Неявка",
};

export function moscowDate(date: Date = new Date()): string {
  return new Date(date.getTime() + 3 * 3600000).toISOString().slice(0, 10);
}

export function localMoscowToIso(date: string, time: string): string {
  const parsed = new Date(`${date}T${time}:00+03:00`);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error("Некорректная дата или время");
  }
  return parsed.toISOString();
}

export function formatDateRu(iso: string): string {
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Europe/Moscow",
    day: "numeric",
    month: "short",
  }).format(new Date(iso));
}

export function formatTimeRu(iso: string): string {
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Europe/Moscow",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function formatMin(min: number): string {
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function hoursSummary(hours: WorkingHourItem[]): string {
  const h = hours[0];
  if (!h) return "Уточните расписание";
  if (h.isClosed) return "Выходной";
  const open = h.openMinutes ?? h.open ?? 1080;
  const close = h.closeMinutes ?? h.close ?? 240;
  return `${formatMin(open)}–${formatMin(close)}`;
}

export function isVenueOpenNow(
  hours: WorkingHourItem[],
  fallbackOpen = true,
  at: Date = new Date(),
): boolean {
  if (!hours.length) return fallbackOpen;
  const local = new Date(at.getTime() + 3 * 3600000);
  const day = local.getUTCDay();
  const min = local.getUTCHours() * 60 + local.getUTCMinutes();
  const prev = (day + 6) % 7;

  return hours.some((h) => {
    if (h.isClosed) return false;
    const open = h.openMinutes ?? h.open ?? 0;
    const close = h.closeMinutes ?? h.close ?? 1440;
    const hDay = h.dayOfWeek ?? day;
    if (open === 0 && close === 1440) return hDay === day;
    if (open < close) return hDay === day && min >= open && min < close;
    return (hDay === day && min >= open) || (hDay === prev && min < close);
  });
}

export function filterMobileEvents(
  events: MobileEvent[],
  venues: MobileVenue[],
  filters: {
    mode: "now" | "tonight" | "date" | "all";
    date?: string;
    category?: string;
    district?: string;
    q?: string;
  },
  now: Date = new Date(),
): MobileEvent[] {
  const venueMap = new Map(venues.map((v) => [v.id, v]));
  const nowMs = now.getTime();
  const today = moscowDate(now);
  const targetDate = filters.mode === "date" ? filters.date || today : today;
  const query = filters.q?.trim().toLowerCase() ?? "";

  return events.filter((ev) => {
    const v = venueMap.get(ev.venueId);
    if (!v) return false;
    const startMs = Date.parse(ev.startsAt);
    const endMs = Date.parse(ev.endsAt);
    if (endMs <= nowMs) return false;
    if (filters.district && v.district !== filters.district) return false;
    if (filters.category && ev.categorySlug !== filters.category) return false;
    if (filters.mode === "now") {
      if (!isVenueOpenNow(v.hours, v.openNow, now)) return false;
      if (!(startMs <= nowMs && endMs > nowMs)) return false;
    } else if (filters.mode === "tonight") {
      const startWin = Date.parse(`${targetDate}T06:00:00+03:00`);
      const endWin = startWin + 24 * 3600000;
      if (!(startMs < endWin && endMs > Math.max(startWin, nowMs))) return false;
    } else if (filters.mode === "date") {
      const dayStart = Date.parse(`${targetDate}T00:00:00+03:00`);
      const dayEnd = dayStart + 24 * 3600000;
      if (!(startMs < dayEnd && endMs > dayStart)) return false;
    }
    if (query) {
      const hay = `${ev.name} ${ev.artist} ${v.name} ${v.kind}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });
}

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

export function buildYandexNavigatorUrl(
  from: { lat: number; lng: number } | null,
  toLat: number,
  toLng: number,
): string {
  const base = `yandexnavi://build_route_on_map?lat_to=${toLat}&lon_to=${toLng}`;
  return from ? `${base}&lat_from=${from.lat}&lon_from=${from.lng}` : base;
}

export function buildYandexWebRouteUrl(
  from: { lat: number; lng: number } | null,
  toLat: number,
  toLng: number,
): string {
  const origin = from ? `${from.lat},${from.lng}` : "";
  return `https://yandex.ru/maps/?rtext=${origin}~${toLat},${toLng}&rtt=auto`;
}
