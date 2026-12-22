import { relations } from "drizzle-orm";
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const cities = pgTable("cities", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  timezone: text("timezone").notNull().default("Europe/Moscow"),
  centerLat: doublePrecision("center_lat").notNull(),
  centerLng: doublePrecision("center_lng").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const roles = pgTable("roles", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
});

export const permissions = pgTable("permissions", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  description: text("description").notNull().default(""),
});

export const rolePermissions = pgTable(
  "role_permissions",
  {
    id: serial("id").primaryKey(),
    roleId: integer("role_id")
      .references(() => roles.id, { onDelete: "cascade" })
      .notNull(),
    permissionId: integer("permission_id")
      .references(() => permissions.id, { onDelete: "cascade" })
      .notNull(),
  },
  (t) => [uniqueIndex("role_permission_unique_idx").on(t.roleId, t.permissionId)],
);

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  uid: text("uid").notNull().unique(),
  email: text("email").notNull(),
  displayName: text("display_name").notNull().default("Гость TuSochi"),
  phone: text("phone").notNull().default(""),
  ageConfirmed: boolean("age_confirmed").notNull().default(false),
  notificationsEnabled: boolean("notifications_enabled").notNull().default(true),
  pushOffersEnabled: boolean("push_offers_enabled").notNull().default(true),
  pushBookingsEnabled: boolean("push_bookings_enabled").notNull().default(true),
  isBlocked: boolean("is_blocked").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const userRoles = pgTable(
  "user_roles",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    roleId: integer("role_id")
      .references(() => roles.id, { onDelete: "cascade" })
      .notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("user_role_unique_idx").on(t.userId, t.roleId)],
);

export const partners = pgTable("partners", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  legalName: text("legal_name").notNull().default(""),
  contactEmail: text("contact_email").notNull(),
  contactPhone: text("contact_phone").notNull().default(""),
  status: text("status").notNull().default("active"), // active | suspended | blocked
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  label: text("label").notNull(),
  stage: integer("stage").notNull().default(1),
  sortOrder: integer("sort_order").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
});

export const venues = pgTable(
  "venues",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    partnerId: integer("partner_id")
      .references(() => partners.id, { onDelete: "cascade" })
      .notNull(),
    cityId: integer("city_id")
      .references(() => cities.id)
      .notNull(),
    name: text("name").notNull(),
    kind: text("kind").notNull(),
    district: text("district").notNull(),
    address: text("address").notNull(),
    latitude: doublePrecision("latitude").notNull(),
    longitude: doublePrecision("longitude").notNull(),
    description: text("description").notNull(),
    phone: text("phone").notNull(),
    ageLimit: text("age_limit").notNull().default("18+"),
    entryInfo: text("entry_info").notNull().default("Вход свободный"),
    specialOffers: text("special_offers").notNull().default(""),
    rules: text("rules").notNull().default(""),
    acceptsBookings: boolean("accepts_bookings").notNull().default(true),
    maxGuests: integer("max_guests").notNull().default(8),
    status: text("status").notNull().default("pending_review"), // draft | pending_review | changes_requested | approved | rejected | hidden
    isFeatured: boolean("is_featured").notNull().default(false),
    priorityWeight: integer("priority_weight").notNull().default(0),
    contentConsent: boolean("content_consent").notNull().default(true),
    artwork: integer("artwork").notNull().default(0),
    coverPhoto: text("cover_photo").notNull().default(""),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    index("venues_status_district_idx").on(t.status, t.district),
    index("venues_partner_idx").on(t.partnerId),
  ],
);

export const workingHours = pgTable(
  "working_hours",
  {
    id: serial("id").primaryKey(),
    venueId: integer("venue_id")
      .references(() => venues.id, { onDelete: "cascade" })
      .notNull(),
    dayOfWeek: integer("day_of_week").notNull(), // 0 (Sun) - 6 (Sat)
    openMinutes: integer("open_minutes").notNull(),
    closeMinutes: integer("close_minutes").notNull(),
    isClosed: boolean("is_closed").notNull().default(false),
  },
  (t) => [uniqueIndex("working_hours_venue_day_idx").on(t.venueId, t.dayOfWeek)],
);

export const employees = pgTable(
  "employees",
  {
    id: serial("id").primaryKey(),
    partnerId: integer("partner_id")
      .references(() => partners.id, { onDelete: "cascade" })
      .notNull(),
    venueId: integer("venue_id")
      .references(() => venues.id, { onDelete: "cascade" })
      .notNull(),
    userId: integer("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    email: text("email").notNull(),
    name: text("name").notNull(),
    roleSlug: text("role_slug").notNull(), // partner_owner | partner_manager | partner_smm | partner_staff
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    index("employees_venue_idx").on(t.venueId),
    index("employees_email_idx").on(t.email),
  ],
);

export const events = pgTable(
  "events",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    venueId: integer("venue_id")
      .references(() => venues.id, { onDelete: "cascade" })
      .notNull(),
    categoryId: integer("category_id")
      .references(() => categories.id)
      .notNull(),
    name: text("name").notNull(),
    description: text("description").notNull(),
    artist: text("artist").notNull().default(""),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    entryInfo: text("entry_info").notNull().default("Вход свободный"),
    priceRub: integer("price_rub").notNull().default(0),
    ageLabel: text("age_label").notNull().default("18+"),
    specialOffers: text("special_offers").notNull().default(""),
    contactPhone: text("contact_phone").notNull().default(""),
    status: text("status").notNull().default("pending_review"), // draft | pending_review | changes_requested | approved | rejected | hidden | expired
    isFeatured: boolean("is_featured").notNull().default(false),
    contentConsent: boolean("content_consent").notNull().default(true),
    artwork: integer("artwork").notNull().default(0),
    coverPhoto: text("cover_photo").notNull().default(""),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    index("events_venue_idx").on(t.venueId),
    index("events_status_time_idx").on(t.status, t.startsAt, t.endsAt),
  ],
);

export const media = pgTable(
  "media",
  {
    id: serial("id").primaryKey(),
    entityType: text("entity_type").notNull(), // venue | event
    entityId: integer("entity_id").notNull(),
    kind: text("kind").notNull().default("photo"), // photo | video
    url: text("url").notNull(),
    caption: text("caption").notNull().default(""),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("media_entity_idx").on(t.entityType, t.entityId)],
);

export const favorites = pgTable(
  "favorites",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    entityType: text("entity_type").notNull(), // venue | event
    entityId: integer("entity_id").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("favorites_user_entity_idx").on(
      t.userId,
      t.entityType,
      t.entityId,
    ),
  ],
);

export const qrPasses = pgTable(
  "qr_passes",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    venueId: integer("venue_id")
      .references(() => venues.id, { onDelete: "cascade" })
      .notNull(),
    eventId: integer("event_id").references(() => events.id, {
      onDelete: "set null",
    }),
    codeHash: text("code_hash").notNull().unique(),
    shortCode: text("short_code").notNull().unique(),
    status: text("status").notNull().default("active"), // active | used | expired | revoked
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    index("qr_passes_user_idx").on(t.userId),
    index("qr_passes_venue_idx").on(t.venueId),
  ],
);

export const visits = pgTable(
  "visits",
  {
    id: serial("id").primaryKey(),
    qrPassId: integer("qr_pass_id")
      .references(() => qrPasses.id, { onDelete: "cascade" })
      .notNull()
      .unique(),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    venueId: integer("venue_id")
      .references(() => venues.id, { onDelete: "cascade" })
      .notNull(),
    eventId: integer("event_id").references(() => events.id, {
      onDelete: "set null",
    }),
    verifiedByEmployeeId: integer("verified_by_employee_id").references(
      () => employees.id,
      { onDelete: "set null" },
    ),
    verifiedByUserId: integer("verified_by_user_id").references(
      () => users.id,
      { onDelete: "set null" },
    ),
    verifiedAt: timestamp("verified_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index("visits_venue_idx").on(t.venueId),
    index("visits_user_idx").on(t.userId),
  ],
);

export type BookingHistoryEntry = {
  status: string;
  at: string;
  actor: string;
  reason: string;
};

export const bookings = pgTable(
  "bookings",
  {
    id: serial("id").primaryKey(),
    venueId: integer("venue_id")
      .references(() => venues.id, { onDelete: "cascade" })
      .notNull(),
    eventId: integer("event_id").references(() => events.id, {
      onDelete: "set null",
    }),
    userId: integer("user_id")
      .references(() => users.id, { onDelete: "cascade" })
      .notNull(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    visitAt: timestamp("visit_at", { withTimezone: true }).notNull(),
    guests: integer("guests").notNull(),
    guestName: text("guest_name").notNull(),
    guestPhone: text("guest_phone").notNull(),
    comment: text("comment").notNull().default(""),
    status: text("status").notNull().default("pending"), // pending | confirmed | declined | alternative_proposed | cancelled_by_guest | cancelled_by_venue | completed | no_show
    alternativeAt: timestamp("alternative_at", { withTimezone: true }),
    history: jsonb("history").$type<BookingHistoryEntry[]>().notNull().default([]),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    index("bookings_venue_idx").on(t.venueId),
    index("bookings_user_idx").on(t.userId),
  ],
);

export const notifications = pgTable(
  "notifications",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").references(() => users.id, {
      onDelete: "cascade",
    }),
    targetRole: text("target_role").notNull().default("user"), // user | partner | all
    title: text("title").notNull(),
    body: text("body").notNull(),
    kind: text("kind").notNull().default("system"), // booking | qr | push | moderation | system
    entityType: text("entity_type").notNull().default(""),
    entityId: integer("entity_id"),
    isRead: boolean("is_read").notNull().default(false),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("notifications_user_idx").on(t.userId)],
);

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: serial("id").primaryKey(),
    partnerId: integer("partner_id")
      .references(() => partners.id, { onDelete: "cascade" })
      .notNull(),
    plan: text("plan").notNull().default("free"), // free | pro
    priceRub: integer("price_rub").notNull().default(0),
    status: text("status").notNull().default("active"), // active | past_due | cancelled
    startsAt: timestamp("starts_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("subscriptions_partner_idx").on(t.partnerId)],
);

export const payments = pgTable(
  "payments",
  {
    id: serial("id").primaryKey(),
    partnerId: integer("partner_id")
      .references(() => partners.id, { onDelete: "cascade" })
      .notNull(),
    subscriptionId: integer("subscription_id").references(
      () => subscriptions.id,
      { onDelete: "set null" },
    ),
    amountRub: integer("amount_rub").notNull(),
    currency: text("currency").notNull().default("RUB"),
    provider: text("provider").notNull().default("yookassa"),
    status: text("status").notNull().default("pending"), // pending | succeeded | failed | refunded
    externalRef: text("external_ref").notNull().default(""),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("payments_partner_idx").on(t.partnerId)],
);

export const analyticsEvents = pgTable(
  "analytics_events",
  {
    id: serial("id").primaryKey(),
    eventType: text("event_type").notNull(), // venue_view | event_view | favorite_add | call_click | route_click | qr_issued | visit_confirmed | booking_created
    venueId: integer("venue_id").references(() => venues.id, {
      onDelete: "cascade",
    }),
    eventId: integer("event_id").references(() => events.id, {
      onDelete: "set null",
    }),
    categoryId: integer("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    userId: integer("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    source: text("source").notNull().default("web"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    index("analytics_venue_type_idx").on(t.venueId, t.eventType, t.createdAt),
  ],
);

export const partnerApplications = pgTable("partner_applications", {
  id: serial("id").primaryKey(),
  applicantUserId: integer("applicant_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  venueName: text("venue_name").notNull(),
  kind: text("kind").notNull(),
  city: text("city").notNull().default("Сочи"),
  district: text("district").notNull(),
  address: text("address").notNull(),
  contactName: text("contact_name").notNull(),
  contactPhone: text("contact_phone").notNull(),
  contactEmail: text("contact_email").notNull(),
  description: text("description").notNull().default(""),
  status: text("status").notNull().default("pending"), // pending | approved | rejected
  reviewNote: text("review_note").notNull().default(""),
  reviewedByUserId: integer("reviewed_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
});

export const complaints = pgTable("complaints", {
  id: serial("id").primaryKey(),
  reporterUserId: integer("reporter_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  entityType: text("entity_type").notNull(), // venue | event | user
  entityId: integer("entity_id").notNull(),
  reason: text("reason").notNull(),
  details: text("details").notNull().default(""),
  status: text("status").notNull().default("open"), // open | resolved | dismissed
  resolutionNote: text("resolution_note").notNull().default(""),
  resolvedByUserId: integer("resolved_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
});

export const adPlacements = pgTable("ad_placements", {
  id: serial("id").primaryKey(),
  venueId: integer("venue_id").references(() => venues.id, {
    onDelete: "cascade",
  }),
  eventId: integer("event_id").references(() => events.id, {
    onDelete: "cascade",
  }),
  title: text("title").notNull(),
  slot: text("slot").notNull().default("catalog_top"), // hero | catalog_top | map_spotlight
  priority: integer("priority").notNull().default(1),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: serial("id").primaryKey(),
    actorUserId: integer("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    actorEmail: text("actor_email").notNull().default("system"),
    actorRole: text("actor_role").notNull().default("system"),
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id").notNull(),
    reason: text("reason").notNull().default(""),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("audit_logs_created_idx").on(t.createdAt)],
);

export const venuesRelations = relations(venues, ({ one, many }) => ({
  partner: one(partners, {
    fields: [venues.partnerId],
    references: [partners.id],
  }),
  city: one(cities, { fields: [venues.cityId], references: [cities.id] }),
  hours: many(workingHours),
  events: many(events),
}));

export const eventsRelations = relations(events, ({ one }) => ({
  venue: one(venues, { fields: [events.venueId], references: [venues.id] }),
  category: one(categories, {
    fields: [events.categoryId],
    references: [categories.id],
  }),
}));

export const workingHoursRelations = relations(workingHours, ({ one }) => ({
  venue: one(venues, {
    fields: [workingHours.venueId],
    references: [venues.id],
  }),
}));
