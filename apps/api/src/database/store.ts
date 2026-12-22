import {
  createDemoCatalog,
  type Venue,
  type Event,
  type Booking,
  type Role,
} from "@tusochi/shared";
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { Pool } from "pg";
export type Session = {
  id: string;
  userId: string;
  role: Role;
  venueId?: string;
  expiresAt: string;
};
export type Audit = {
  id: string;
  actor: string;
  action: string;
  target: string;
  at: string;
  reason: string;
};
export type State = {
  venues: Venue[];
  events: Event[];
  bookings: Booking[];
  users: { id: string; is_demo: true }[];
  sessions: Session[];
  audit: Audit[];
  idempotency: {
    id: string;
    fingerprint: string;
    bookingId: string;
    guestId: string;
  }[];
  outbox: { id: string; bookingId: string; status: string; at: string }[];
};
export const freshState = (): State => {
  const c = createDemoCatalog();
  return {
    venues: c.venues,
    events: c.events,
    bookings: [],
    users: [],
    sessions: [],
    audit: [],
    idempotency: [],
    outbox: [],
  };
};
const tableMap: Record<keyof State, string> = {
  venues: "venues",
  events: "events",
  bookings: "table_booking_requests",
  users: "users",
  sessions: "sessions",
  audit: "audit_log",
  idempotency: "idempotency_keys",
  outbox: "notifications_outbox",
};
// Деморежим работает без Docker. PostgreSQL использует ту же транзакционную границу.
export class Store {
  private queue: Promise<unknown> = Promise.resolve();
  private state: State | undefined;
  private pool: Pool | undefined;
  constructor(
    private file = resolve(process.cwd(), "../../work/demo-state.json"),
    databaseUrl = process.env.DATABASE_URL,
  ) {
    if (databaseUrl) {
      try {
        this.pool = new Pool({ connectionString: databaseUrl });
      } catch {
        console.warn("DB not connected — in-memory/file demo store active");
      }
    }
  }
  async transaction<T>(fn: (state: State) => T | Promise<T>): Promise<T> {
    const run = async () => {
      if (this.pool) {
        const client = await this.pool.connect();
        try {
          await client.query("BEGIN");
          await client.query("SELECT pg_advisory_xact_lock(73421)");
          const state = {} as State;
          for (const key of Object.keys(tableMap) as (keyof State)[]) {
            const r = await client.query(
              `SELECT payload FROM ${tableMap[key]}`,
            );
            Object.assign(state, { [key]: r.rows.map((row) => row.payload) });
          }
          const result = await fn(state);
          for (const key of [
            ...Object.keys(tableMap),
          ].reverse() as (keyof State)[])
            await client.query(`DELETE FROM ${tableMap[key]}`);
          // Порядок важен для внешних ключей: пользователи, затем заведения и заявки.
          for (const key of [
            "users",
            "venues",
            "events",
            "bookings",
            "sessions",
            "audit",
            "idempotency",
            "outbox",
          ] as (keyof State)[])
            for (const row of state[key])
              await client.query(
                `INSERT INTO ${tableMap[key]} (id,payload) VALUES ($1,$2)`,
                [row.id, JSON.stringify(row)],
              );
          await client.query("COMMIT");
          return result;
        } catch (error) {
          await client.query("ROLLBACK");
          throw error;
        } finally {
          client.release();
        }
      }
      if (!this.state) {
        try {
          this.state = JSON.parse(await readFile(this.file, "utf8")) as State;
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
          this.state = freshState();
        }
      }
      const next = structuredClone(this.state);
      const result = await fn(next);
      await mkdir(dirname(this.file), { recursive: true });
      await writeFile(`${this.file}.tmp`, JSON.stringify(next, null, 2));
      await rename(`${this.file}.tmp`, this.file);
      this.state = next;
      return structuredClone(result);
    };
    const promise = this.queue.then(run);
    this.queue = promise.catch(() => {});
    return promise;
  }
  async close() {
    await this.pool?.end();
  }
}
