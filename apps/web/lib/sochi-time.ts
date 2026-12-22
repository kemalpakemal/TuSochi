export const SOCHI_TIME_ZONE = "Europe/Moscow";

export const SOCHI_DISTRICTS = [
  "Центральный",
  "Хостинский",
  "Адлерский",
  "Лазаревский",
] as const;

export const DISTRICT_COORDS: Record<string, { lat: number; lng: number }> = {
  Центральный: { lat: 43.585472, lng: 39.723098 },
  Хостинский: { lat: 43.5162, lng: 39.8659 },
  Адлерский: { lat: 43.4281, lng: 39.9234 },
  Лазаревский: { lat: 43.9082, lng: 39.3275 },
};

export function moscowDateString(date: Date = new Date()): string {
  return new Date(date.getTime() + 3 * 3600000).toISOString().slice(0, 10);
}

export function localMoscowToUtc(date: string, time: string): Date {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)
  ) {
    throw new Error("Некорректная дата или время");
  }
  const result = new Date(`${date}T${time}:00+03:00`);
  if (Number.isNaN(result.getTime()) || moscowDateString(result) !== date) {
    throw new Error("Некорректная дата или время");
  }
  return result;
}

export function formatRuDate(isoOrDate: string | Date): string {
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: SOCHI_TIME_ZONE,
    day: "numeric",
    month: "long",
  }).format(new Date(isoOrDate));
}

export function formatRuTime(isoOrDate: string | Date): string {
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: SOCHI_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(isoOrDate));
}

export function formatMinutesLabel(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export type WorkingHourRow = {
  dayOfWeek: number;
  openMinutes: number;
  closeMinutes: number;
  isClosed: boolean;
};

export function isVenueOpenAt(
  hours: WorkingHourRow[],
  at: Date = new Date(),
): boolean {
  if (!hours.length) return true;
  const local = new Date(at.getTime() + 3 * 3600000);
  const day = local.getUTCDay();
  const minutes = local.getUTCHours() * 60 + local.getUTCMinutes();
  const prevDay = (day + 6) % 7;

  return hours.some((h) => {
    if (h.isClosed) return false;
    if (h.openMinutes === 0 && h.closeMinutes === 1440) {
      return h.dayOfWeek === day;
    }
    if (h.openMinutes < h.closeMinutes) {
      return (
        h.dayOfWeek === day &&
        minutes >= h.openMinutes &&
        minutes < h.closeMinutes
      );
    }
    // Cross-midnight schedule (e.g., 16:00 -> 04:00)
    return (
      (h.dayOfWeek === day && minutes >= h.openMinutes) ||
      (h.dayOfWeek === prevDay && minutes < h.closeMinutes)
    );
  });
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function estimateEtaMinutes(distanceKm: number, mode: "auto" | "pd" = "auto"): number {
  if (mode === "pd") {
    return Math.max(2, Math.round((distanceKm / 4.5) * 60));
  }
  // Sochi coastal traffic average ~28 km/h
  return Math.max(3, Math.round((distanceKm / 28) * 60 + 2));
}

export function buildYandexMapsRouteUrl(
  fromLat: number | null,
  fromLng: number | null,
  toLat: number,
  toLng: number,
  rtt: "auto" | "pd" | "mt" = "auto",
): string {
  const from =
    fromLat !== null && fromLng !== null ? `${fromLat},${fromLng}` : "";
  return `https://yandex.ru/maps/?rtext=${from}~${toLat},${toLng}&rtt=${rtt}`;
}

export function buildYandexNavigatorUrl(
  fromLat: number | null,
  fromLng: number | null,
  toLat: number,
  toLng: number,
): string {
  const params = new URLSearchParams({
    lat_to: String(toLat),
    lon_to: String(toLng),
  });
  if (fromLat !== null && fromLng !== null) {
    params.set("lat_from", String(fromLat));
    params.set("lon_from", String(fromLng));
  }
  return `yandexnavi://build_route_on_map?${params.toString()}`;
}

export function isEventVisibleInMode(
  startsAt: Date,
  endsAt: Date,
  mode: "now" | "tonight" | "date" | "all",
  dateParam?: string,
  now: Date = new Date(),
): boolean {
  const nowMs = now.getTime();
  const startMs = startsAt.getTime();
  const endMs = endsAt.getTime();

  // Expired events are always hidden
  if (endMs <= nowMs) return false;

  if (mode === "all") return true;
  if (mode === "now") {
    return startMs <= nowMs && endMs > nowMs;
  }

  const today = moscowDateString(now);
  const targetDate = mode === "date" ? dateParam || today : today;

  if (mode === "tonight") {
    // Today's window in Sochi: from 06:00 today through 06:00 tomorrow (supports post-midnight continuation)
    const windowStart = Date.parse(`${targetDate}T06:00:00+03:00`);
    const windowEnd = windowStart + 24 * 3600000;
    return startMs < windowEnd && endMs > Math.max(windowStart, nowMs);
  }

  // Specific date mode
  const dayStart = Date.parse(`${targetDate}T00:00:00+03:00`);
  const dayEnd = dayStart + 24 * 3600000;
  return startMs < dayEnd && endMs > dayStart;
}

export const PARTNER_PERMISSION_MAP: Record<string, string[]> = {
  partner_owner: [
    "venue.edit",
    "event.manage",
    "media.manage",
    "qr.scan",
    "booking.manage",
    "staff.manage",
    "analytics.view",
    "subscription.manage",
  ],
  partner_manager: [
    "venue.edit",
    "event.manage",
    "media.manage",
    "qr.scan",
    "booking.manage",
    "analytics.view",
  ],
  partner_smm: ["event.manage", "media.manage", "analytics.view"],
  partner_staff: ["qr.scan"],
};
