import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { initializeApp, getApps, getApp } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import firebaseConfig from "../../../firebase-applet-config.json";
import type {
  MobileBusiness,
  MobileCabinet,
  MobileCatalog,
  MobileEvent,
  MobileQrPass,
  MobileVenue,
} from "./sochi";

const API = process.env.EXPO_PUBLIC_API_URL || "http://localhost:3000/api";
const CATALOG_CACHE_KEY = "tusochi:mobile:catalog:v2";
const QR_CACHE_KEY = "tusochi:mobile:qr:v2";

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const mobileAuth = getAuth(app);

export class ApiError extends Error {
  constructor(
    message: string,
    public status = 0,
  ) {
    super(message);
  }
}

async function getIdToken(): Promise<string | undefined> {
  await mobileAuth.authStateReady();
  return mobileAuth.currentUser
    ? mobileAuth.currentUser.getIdToken()
    : undefined;
}

async function request<T>(
  path: string,
  method = "GET",
  body?: unknown,
  requireAuth = false,
  idempotencyKey?: string,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const token = await getIdToken();
    if (requireAuth && !token) {
      throw new ApiError("Войдите в аккаунт в разделе «Профиль»", 401);
    }
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;

    const response = await fetch(`${API}${path}`, {
      method,
      signal: controller.signal,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    const data = text ? JSON.parse(text) : {};
    if (!response.ok) {
      throw new ApiError(
        data.message || "Ошибка сервера",
        response.status,
      );
    }
    return data as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      "Нет связи с сервером. Показаны сохранённые на устройстве данные.",
      0,
    );
  } finally {
    clearTimeout(timer);
  }
}

type RawCatalog = {
  venues: Array<{
    id: number;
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
    hours: Array<{
      dayOfWeek: number;
      openMinutes: number;
      closeMinutes: number;
      isClosed: boolean;
    }>;
  }>;
  events: Array<{
    id: number;
    slug: string;
    venueId: number;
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
  }>;
  categories: Array<{ slug: string; label: string }>;
  sochiDate: string;
};

function mapCatalog(raw: RawCatalog): MobileCatalog {
  const venues: MobileVenue[] = raw.venues.map((v) => ({
    ...v,
    id: String(v.id),
    numericId: v.id,
  }));
  const events: MobileEvent[] = raw.events.map((e) => ({
    ...e,
    id: String(e.id),
    numericId: e.id,
    venueId: String(e.venueId),
    numericVenueId: e.venueId,
  }));
  return {
    venues,
    events,
    categories: raw.categories,
    sochiDate: raw.sochiDate,
  };
}

export async function saveMobileCatalogCache(data: MobileCatalog): Promise<void> {
  await AsyncStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(data));
}

export async function loadMobileCatalogCache(): Promise<MobileCatalog | null> {
  try {
    const raw = await AsyncStorage.getItem(CATALOG_CACHE_KEY);
    return raw ? (JSON.parse(raw) as MobileCatalog) : null;
  } catch {
    return null;
  }
}

export async function saveMobileQrCache(passes: MobileQrPass[]): Promise<void> {
  const active = passes.filter(
    (p) => p.status === "active" && Date.parse(p.expiresAt) > Date.now(),
  );
  await AsyncStorage.setItem(QR_CACHE_KEY, JSON.stringify(active));
}

export async function loadMobileQrCache(): Promise<MobileQrPass[]> {
  try {
    const raw = await AsyncStorage.getItem(QR_CACHE_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as MobileQrPass[];
    return list.filter(
      (p) => p.status === "active" && Date.parse(p.expiresAt) > Date.now(),
    );
  } catch {
    return [];
  }
}

export const mobileSession = {
  subscribe: (cb: (u: User | null) => void) =>
    onAuthStateChanged(mobileAuth, cb),
  signInEmail: (email: string, password: string) =>
    signInWithEmailAndPassword(mobileAuth, email.trim(), password),
  registerEmail: (email: string, password: string) =>
    createUserWithEmailAndPassword(mobileAuth, email.trim(), password),
  signInGoogleWeb: () => {
    if (Platform.OS !== "web") {
      throw new ApiError("Используйте вход по email и паролю в приложении");
    }
    return signInWithPopup(mobileAuth, new GoogleAuthProvider());
  },
  signOut: () => signOut(mobileAuth),
};

export const api = {
  catalog: async (coords?: { lat: number; lng: number } | null) => {
    const qs = coords
      ? `?mode=all&lat=${coords.lat}&lng=${coords.lng}`
      : "?mode=all";
    const raw = await request<RawCatalog>(`/catalog${qs}`);
    const mapped = mapCatalog(raw);
    await saveMobileCatalogCache(mapped);
    return mapped;
  },
  cabinet: async () => {
    const cab = await request<MobileCabinet>("/me", "GET", undefined, true);
    await saveMobileQrCache(cab.qrPasses);
    return cab;
  },
  issueQrPass: async (
    venueId: number,
    eventId?: number,
    meta?: { venueName: string; venueSlug: string; eventName?: string | null },
  ) => {
    const pass = await request<{
      id: number;
      shortCode: string;
      status: string;
      expiresAt: string;
    }>("/qr-passes", "POST", { venueId, eventId }, true);
    const enriched: MobileQrPass = {
      ...pass,
      venueName: meta?.venueName ?? "Площадка TuSochi",
      venueSlug: meta?.venueSlug ?? "",
      eventName: meta?.eventName ?? null,
    };
    const existing = await loadMobileQrCache();
    await saveMobileQrCache([
      enriched,
      ...existing.filter((p) => p.id !== enriched.id),
    ]);
    return enriched;
  },
  toggleFavorite: (entityType: "venue" | "event", entityId: number) =>
    request<{ favorited: boolean }>(
      "/favorites/toggle",
      "POST",
      { entityType, entityId },
      true,
    ),
  book: (
    input: {
      venueId: number;
      eventId?: number;
      visitAt: string;
      guests: number;
      guestName: string;
      guestPhone: string;
      comment?: string;
    },
    idempotencyKey: string,
  ) =>
    request<{ id: number }>(
      "/bookings",
      "POST",
      input,
      true,
      idempotencyKey,
    ),
  bookingAction: (
    id: number,
    action: "cancel_guest" | "accept_alternative",
  ) =>
    request(`/me/bookings/${id}/${action}`, "POST", {}, true),
  trackAnalytics: (
    eventType: "venue_view" | "event_view" | "call_click" | "route_click",
    venueId: number,
    eventId?: number,
  ) =>
    request(
      "/analytics/track",
      "POST",
      { eventType, venueId, eventId },
      false,
    ).catch(() => {}),
  deleteAccount: async () => {
    await request("/me", "DELETE", undefined, true);
    await AsyncStorage.multiRemove([CATALOG_CACHE_KEY, QR_CACHE_KEY]);
    await signOut(mobileAuth);
  },
  businessDashboard: () =>
    request<MobileBusiness>("/business", "GET", undefined, true),
  verifyQrPass: (code: string) =>
    request<{
      visitId: number;
      shortCode: string;
      verifiedAt: string;
      guestName: string;
      eventName: string;
    }>("/business/qr/verify", "POST", { code }, true),
  businessBookingAction: (
    bookingId: number,
    action: "confirm" | "decline",
  ) =>
    request(`/business/bookings/${bookingId}/${action}`, "POST", {}, true),
};
