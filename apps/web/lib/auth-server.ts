import { and, eq } from "drizzle-orm";
import { db } from "../../../src/db/index.ts";
import {
  employees,
  roles,
  userRoles,
  users,
} from "../../../src/db/schema.ts";
import { verifyBearerRequest } from "./firebase-admin.ts";
import { PARTNER_PERMISSION_MAP } from "./sochi-time.ts";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export type AuthUserContext = {
  user: typeof users.$inferSelect;
  roles: string[];
  isAdmin: boolean;
  employee: {
    id: number;
    partnerId: number;
    venueId: number;
    roleSlug: string;
    permissions: string[];
  } | null;
};

export async function resolveOptionalUser(
  req: Request,
): Promise<AuthUserContext | null> {
  const decoded = await verifyBearerRequest(req);
  if (!decoded) return null;

  const email = (decoded.email ?? "").toLowerCase();
  const displayName = decoded.name || email.split("@")[0] || "Гость TuSochi";

  try {
    const [upserted] = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email,
        displayName,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          updatedAt: new Date(),
        },
      })
      .returning();

    if (!upserted) {
      throw new ApiError(500, "Не удалось синхронизировать профиль");
    }

    if (upserted.isBlocked) {
      throw new ApiError(403, "Ваш аккаунт заблокирован администрацией");
    }

    // Ensure guest role exists
    const guestRoleRows = await db
      .select({ id: roles.id })
      .from(roles)
      .where(eq(roles.slug, "guest"))
      .limit(1);
    if (guestRoleRows[0]) {
      await db
        .insert(userRoles)
        .values({ userId: upserted.id, roleId: guestRoleRows[0].id })
        .onConflictDoNothing();
    }

    // Auto-elevate configured ADMIN_EMAIL if present
    const adminEmailEnv = process.env["ADMIN_EMAIL"]?.trim().toLowerCase();
    if (adminEmailEnv && email && email === adminEmailEnv) {
      const adminRoleRows = await db
        .select({ id: roles.id })
        .from(roles)
        .where(eq(roles.slug, "admin"))
        .limit(1);
      if (adminRoleRows[0]) {
        await db
          .insert(userRoles)
          .values({ userId: upserted.id, roleId: adminRoleRows[0].id })
          .onConflictDoNothing();
      }
    }

    const assignedRoles = await db
      .select({ slug: roles.slug })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(eq(userRoles.userId, upserted.id));

    const roleSlugs = assignedRoles.map((r) => r.slug);
    const isAdmin = roleSlugs.includes("admin");

    // Link employee record by userId or email
    let empRows = await db
      .select()
      .from(employees)
      .where(and(eq(employees.userId, upserted.id), eq(employees.isActive, true)))
      .limit(1);

    if (!empRows[0] && email) {
      const byEmail = await db
        .select()
        .from(employees)
        .where(and(eq(employees.email, email), eq(employees.isActive, true)))
        .limit(1);
      if (byEmail[0]) {
        const [linked] = await db
          .update(employees)
          .set({ userId: upserted.id })
          .where(eq(employees.id, byEmail[0].id))
          .returning();
        if (linked) empRows = [linked];
      }
    }

    const emp = empRows[0]
      ? {
          id: empRows[0].id,
          partnerId: empRows[0].partnerId,
          venueId: empRows[0].venueId,
          roleSlug: empRows[0].roleSlug,
          permissions: PARTNER_PERMISSION_MAP[empRows[0].roleSlug] ?? [],
        }
      : null;

    return {
      user: upserted,
      roles: roleSlugs,
      isAdmin,
      employee: emp,
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error("Auth context resolution failed:", error);
    throw new ApiError(500, "Ошибка проверки авторизации");
  }
}

export async function requireAuthUser(req: Request): Promise<AuthUserContext> {
  const ctx = await resolveOptionalUser(req);
  if (!ctx) {
    throw new ApiError(401, "Требуется вход в аккаунт");
  }
  return ctx;
}

export function requirePermission(
  ctx: AuthUserContext,
  permission: string,
): NonNullable<AuthUserContext["employee"]> {
  if (!ctx.employee) {
    throw new ApiError(403, "Нет доступа к кабинету заведения");
  }
  if (!ctx.employee.permissions.includes(permission)) {
    throw new ApiError(403, "Недостаточно полномочий для этого действия");
  }
  return ctx.employee;
}

export function requireAdmin(ctx: AuthUserContext): void {
  if (!ctx.isAdmin) {
    throw new ApiError(403, "Требуются права администратора платформы");
  }
}
