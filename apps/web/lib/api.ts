import { catalogSchema, venueSchema, eventSchema } from "@tusochi/shared";
const BASE = process.env.API_URL || "http://localhost:4000";
async function get(path: string) {
  const response = await fetch(`${BASE}${path}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    if (response.status === 404) return null;
    throw new Error("Каталог временно недоступен");
  }
  return response.json();
}
export const getCatalog = async () =>
  catalogSchema.parse(await get("/catalog"));
export const getVenue = async (slug: string) => {
  const data = await get(`/venues/${encodeURIComponent(slug)}`);
  return data ? venueSchema.parse(data) : null;
};
export const getEvent = async (slug: string) => {
  const data = await get(`/events/${encodeURIComponent(slug)}`);
  return data ? eventSchema.parse(data) : null;
};
