"use client";

import type { PublicCatalogData } from "./api.ts";

const CATALOG_CACHE_KEY = "tusochi:offline:catalog:v1";
const QR_CACHE_KEY = "tusochi:offline:qr-passes:v1";

export type CachedQrPass = {
  id: number;
  shortCode: string;
  status: string;
  expiresAt: string;
  venueName?: string;
  venueSlug?: string;
  venueAddress?: string;
  eventName?: string | null;
  qrSvg: string;
};

export function saveCachedCatalog(data: PublicCatalogData): void {
  try {
    if (typeof window === "undefined") return;
    localStorage.setItem(
      CATALOG_CACHE_KEY,
      JSON.stringify({ savedAt: new Date().toISOString(), data }),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCachedCatalog(): {
  savedAt: string;
  data: PublicCatalogData;
} | null {
  try {
    if (typeof window === "undefined") return null;
    const raw = localStorage.getItem(CATALOG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      savedAt?: string;
      data?: PublicCatalogData;
    };
    if (!parsed?.data?.venues || !parsed?.savedAt) return null;
    return { savedAt: parsed.savedAt, data: parsed.data };
  } catch {
    return null;
  }
}

export function saveCachedQrPasses(passes: CachedQrPass[]): void {
  try {
    if (typeof window === "undefined") return;
    const active = passes.filter(
      (p) => p.status === "active" && Date.parse(p.expiresAt) > Date.now(),
    );
    localStorage.setItem(QR_CACHE_KEY, JSON.stringify(active));
  } catch {
    // Ignore storage quota errors
  }
}

export function upsertCachedQrPass(pass: CachedQrPass): void {
  const existing = loadCachedQrPasses();
  const next = [pass, ...existing.filter((p) => p.id !== pass.id)];
  saveCachedQrPasses(next);
}

export function loadCachedQrPasses(): CachedQrPass[] {
  try {
    if (typeof window === "undefined") return [];
    const raw = localStorage.getItem(QR_CACHE_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as CachedQrPass[];
    return Array.isArray(list)
      ? list.filter(
          (p) => p.status === "active" && Date.parse(p.expiresAt) > Date.now(),
        )
      : [];
  } catch {
    return [];
  }
}
