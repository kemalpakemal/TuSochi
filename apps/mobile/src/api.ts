import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import {
  bookingListSchema,
  bookingSchema,
  catalogSchema,
  type BookingInput,
  type BookingAction,
} from "@tusochi/shared";
const API = process.env.EXPO_PUBLIC_API_URL || "http://localhost:4000";
const storage = {
  get: () =>
    Platform.OS === "web"
      ? AsyncStorage.getItem("guest-session")
      : SecureStore.getItemAsync("guest-session"),
  set: (v: string) =>
    Platform.OS === "web"
      ? AsyncStorage.setItem("guest-session", v)
      : SecureStore.setItemAsync("guest-session", v),
  clear: () =>
    Platform.OS === "web"
      ? AsyncStorage.removeItem("guest-session")
      : SecureStore.deleteItemAsync("guest-session"),
};
export class ApiError extends Error {
  constructor(
    message: string,
    public status = 0,
  ) {
    super(message);
  }
}
async function request(
  path: string,
  method = "GET",
  body?: unknown,
  token?: string,
  key?: string,
) {
  const controller = new AbortController(),
    timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(`${API}${path}`, {
      method,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(key ? { "Idempotency-Key": key } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json();
    if (response.status === 401 && token) {
      await storage.clear();
      throw new ApiError("Сессия устройства истекла. Повторите действие.", 401);
    }
    if (!response.ok)
      throw new ApiError(data.message || "Ошибка сервера", response.status);
    return data;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      "Нет связи с сервером. Проверьте подключение и повторите.",
    );
  } finally {
    clearTimeout(timer);
  }
}
let pendingSession: Promise<string> | undefined;
async function guestToken() {
  const saved = await storage.get();
  if (saved) {
    const session = JSON.parse(saved) as { token: string; expiresAt: string };
    if (Date.parse(session.expiresAt) > Date.now()) return session.token;
    await storage.clear();
  }
  if (!pendingSession)
    pendingSession = request("/auth/guest", "POST")
      .then(async (session) => {
        await storage.set(JSON.stringify(session));
        return session.token as string;
      })
      .finally(() => {
        pendingSession = undefined;
      });
  return pendingSession;
}
export const api = {
  catalog: async () => catalogSchema.parse(await request("/catalog")),
  bookings: async () =>
    bookingListSchema.parse(
      await request("/me/bookings", "GET", undefined, await guestToken()),
    ),
  book: async (input: BookingInput, key: string) =>
    bookingSchema.parse(
      await request("/bookings", "POST", input, await guestToken(), key),
    ),
  action: async (id: string, action: BookingAction) =>
    bookingSchema.parse(
      await request(
        `/me/bookings/${id}/${action}`,
        "POST",
        {},
        await guestToken(),
      ),
    ),
  remove: async () => {
    await request("/me", "DELETE", undefined, await guestToken());
    await storage.clear();
  },
};
