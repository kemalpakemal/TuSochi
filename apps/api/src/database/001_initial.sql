BEGIN;
CREATE TABLE IF NOT EXISTS schema_migrations (version integer PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
-- JSONB сохраняет общий проверенный Zod-контракт. Важные связи проверяет PostgreSQL.
CREATE TABLE IF NOT EXISTS users (id text PRIMARY KEY, payload jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS venues (id text PRIMARY KEY, payload jsonb NOT NULL, status text GENERATED ALWAYS AS (payload->>'status') STORED, is_demo boolean GENERATED ALWAYS AS ((payload->>'is_demo')::boolean) STORED);
CREATE TABLE IF NOT EXISTS events (id text PRIMARY KEY, payload jsonb NOT NULL, venue_id text GENERATED ALWAYS AS (payload->>'venueId') STORED REFERENCES venues(id) DEFERRABLE INITIALLY DEFERRED, is_demo boolean GENERATED ALWAYS AS ((payload->>'is_demo')::boolean) STORED);
CREATE TABLE IF NOT EXISTS table_booking_requests (id text PRIMARY KEY, payload jsonb NOT NULL, venue_id text GENERATED ALWAYS AS (payload->>'venueId') STORED REFERENCES venues(id) DEFERRABLE INITIALLY DEFERRED, guest_id text GENERATED ALWAYS AS (payload->>'guestId') STORED REFERENCES users(id) DEFERRABLE INITIALLY DEFERRED);
CREATE TABLE IF NOT EXISTS sessions (id text PRIMARY KEY, payload jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS audit_log (id text PRIMARY KEY, payload jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS idempotency_keys (id text PRIMARY KEY, payload jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS notifications_outbox (id text PRIMARY KEY, payload jsonb NOT NULL);
CREATE INDEX IF NOT EXISTS booking_venue_idx ON table_booking_requests(venue_id);
CREATE INDEX IF NOT EXISTS booking_guest_idx ON table_booking_requests(guest_id);
CREATE INDEX IF NOT EXISTS events_venue_idx ON events(venue_id);
CREATE OR REPLACE VIEW booking_status_history AS SELECT b.id AS booking_id, h.value AS entry FROM table_booking_requests b CROSS JOIN LATERAL jsonb_array_elements(b.payload->'history') h;
CREATE OR REPLACE VIEW venue_hours AS SELECT v.id AS venue_id, h.value AS hours FROM venues v CROSS JOIN LATERAL jsonb_array_elements(v.payload->'hours') h;
INSERT INTO schema_migrations(version) VALUES(1) ON CONFLICT DO NOTHING;
COMMIT;
