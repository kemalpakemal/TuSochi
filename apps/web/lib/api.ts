import {
  getPublicCatalog,
  getPublicEventBySlug,
  getPublicVenueBySlug,
  type CatalogFilters,
} from "./platform.ts";

export const getCatalog = (filters?: Partial<CatalogFilters>) =>
  getPublicCatalog(filters);

export const getVenue = (slug: string) => getPublicVenueBySlug(slug);

export const getEvent = (slug: string) => getPublicEventBySlug(slug);

export type PublicCatalogData = Awaited<ReturnType<typeof getPublicCatalog>>;
export type PublicVenueDetail = NonNullable<
  Awaited<ReturnType<typeof getPublicVenueBySlug>>
>;
export type PublicEventDetail = NonNullable<
  Awaited<ReturnType<typeof getPublicEventBySlug>>
>;
