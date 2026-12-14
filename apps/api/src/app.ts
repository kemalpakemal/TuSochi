import "reflect-metadata";
import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Inject,
  Module,
  Param,
  Patch,
  Post,
  Query,
  type ArgumentsHost,
  type ExceptionFilter,
  HttpException,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { json, type Request, type Response, type NextFunction } from "express";
import { z, ZodError } from "zod";
import { actionSchema } from "@tusochi/shared";
import { Domain, DomainError } from "./domain";
const filtersSchema = z.object({
  q: z.string().max(120).optional(),
  district: z.string().optional(),
  category: z.string().optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  mode: z.enum(["now", "tonight", "date", "all"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});
@Controller()
class ApiController {
  constructor(@Inject(Domain) private domain: Domain) {}
  @Get("health") health() {
    return { ok: true, mode: "demo", version: "0.1.0" };
  }
  @Post("auth/guest") guest() {
    return this.domain.createSession("guest");
  }
  @Post("auth/staff") staff(@Body() input: unknown) {
    const data = z
      .object({
        role: z.enum(["partner", "admin"]),
        secret: z.string().min(16).max(256),
      })
      .parse(input);
    return this.domain.createSession(data.role, data.secret);
  }
  @Get("catalog") catalog(@Query() query: unknown) {
    return this.domain.catalog(filtersSchema.parse(query));
  }
  @Get("venues") async venues(@Query() query: unknown) {
    const f = filtersSchema.parse(query),
      c = await this.domain.catalog(f);
    return c.venues
      .filter((v) => !f.q || v.name.toLowerCase().includes(f.q.toLowerCase()))
      .slice(f.offset, f.offset + f.limit);
  }
  @Get("events") async events(@Query() query: unknown) {
    const f = filtersSchema.parse(query),
      c = await this.domain.catalog(f);
    return c.events.slice(f.offset, f.offset + f.limit);
  }
  @Get("venues/:slug") async venue(@Param("slug") slug: string) {
    const item = (await this.domain.catalog()).venues.find(
      (v) => v.slug === slug,
    );
    if (!item) throw new DomainError(404, "Заведение не найдено");
    return item;
  }
  @Get("events/:slug") async event(@Param("slug") slug: string) {
    const item = (await this.domain.catalog()).events.find(
      (e) => e.slug === slug,
    );
    if (!item) throw new DomainError(404, "Событие не найдено");
    return item;
  }
  @Get("discovery/map") map(@Query() query: unknown) {
    return this.domain.catalog(filtersSchema.parse(query));
  }
  @Get("search") async search(@Query() query: unknown) {
    const filters = filtersSchema.parse(query);
    const result = await this.domain.catalog(filters);
    const q = filters.q?.toLocaleLowerCase("ru");
    return {
      ...result,
      venues: result.venues.filter(
        (v) => !q || `${v.name} ${v.kind}`.toLocaleLowerCase("ru").includes(q),
      ),
    };
  }
  @Post("bookings") async book(
    @Headers("authorization") auth: string,
    @Headers("idempotency-key") key: string,
    @Body() input: unknown,
  ) {
    return this.domain.createBooking(
      await this.domain.auth(auth, "guest"),
      key || "",
      input,
    );
  }
  @Get("me/bookings") async mine(@Headers("authorization") auth: string) {
    return this.domain.bookings(await this.domain.auth(auth, "guest"));
  }
  @Post("me/bookings/:id/:action") async guestAction(
    @Headers("authorization") auth: string,
    @Param("id") id: string,
    @Param("action") action: string,
    @Body() input: unknown,
  ) {
    return this.domain.changeBooking(
      await this.domain.auth(auth, "guest"),
      id,
      actionSchema.parse(action),
      input,
    );
  }
  @Delete("me") async forget(@Headers("authorization") auth: string) {
    return this.domain.deleteGuest(await this.domain.auth(auth, "guest"));
  }
  @Get("partner") async partner(@Headers("authorization") auth: string) {
    return this.domain.partnerData(await this.domain.auth(auth, "partner"));
  }
  @Get("partner/bookings") async incoming(
    @Headers("authorization") auth: string,
  ) {
    return this.domain.bookings(await this.domain.auth(auth, "partner"));
  }
  @Post("partner/bookings/:id/:action") async partnerAction(
    @Headers("authorization") auth: string,
    @Param("id") id: string,
    @Param("action") action: string,
    @Body() input: unknown,
  ) {
    return this.domain.changeBooking(
      await this.domain.auth(auth, "partner"),
      id,
      actionSchema.parse(action === "cancel" ? "cancel_venue" : action),
      input,
    );
  }
  @Patch("partner/venues/:id") async editVenue(
    @Headers("authorization") auth: string,
    @Param("id") id: string,
    @Body() input: unknown,
  ) {
    return this.domain.editVenue(
      await this.domain.auth(auth, "partner"),
      id,
      input,
    );
  }
  @Post("partner/events") async createEvent(
    @Headers("authorization") auth: string,
    @Body() input: unknown,
  ) {
    return this.domain.editEvent(
      await this.domain.auth(auth, "partner"),
      undefined,
      input,
    );
  }
  @Patch("partner/events/:id") async editEvent(
    @Headers("authorization") auth: string,
    @Param("id") id: string,
    @Body() input: unknown,
  ) {
    return this.domain.editEvent(
      await this.domain.auth(auth, "partner"),
      id,
      input,
    );
  }
  @Get("admin") async admin(@Headers("authorization") auth: string) {
    await this.domain.auth(auth, "admin");
    return this.domain.adminData();
  }
  @Post("admin/venues") async addVenue(
    @Headers("authorization") auth: string,
    @Body() input: unknown,
  ) {
    return this.domain.addVenue(await this.domain.auth(auth, "admin"), input);
  }
  @Post("admin/:kind/:id/moderate") async moderate(
    @Headers("authorization") auth: string,
    @Param("kind") kind: string,
    @Param("id") id: string,
    @Body() input: unknown,
  ) {
    return this.domain.moderate(
      await this.domain.auth(auth, "admin"),
      z.enum(["venues", "events"]).parse(kind),
      id,
      input,
    );
  }
}
class Errors implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const status =
      error instanceof DomainError
        ? error.status
        : error instanceof ZodError
          ? 400
          : error instanceof HttpException
            ? error.getStatus()
            : error instanceof Error &&
                /время|переход|Заведение|гостей|выбран|заявки/.test(
                  error.message,
                )
              ? 400
              : 500;
    const message =
      error instanceof ZodError
        ? error.issues
            .map((i) => `${i.path.join(".")}: ${i.message}`)
            .join("; ")
        : status === 500
          ? "Не удалось выполнить запрос"
          : (error as Error).message;
    res.status(status).json({ message });
  }
}
export async function createApp(domain: Domain) {
  @Module({
    controllers: [ApiController],
    providers: [{ provide: Domain, useValue: domain }],
  })
  class AppModule {}
  const app = await NestFactory.create(AppModule, {
    logger: ["error", "warn"],
    bodyParser: false,
  });
  app.use(
    ["/partner/events", "/partner/venues", "/admin/venues"],
    json({ limit: "600kb" }),
  );
  app.use(json({ limit: "24kb" }));
  app.useGlobalFilters(new Errors());
  app.enableCors({
    origin: (
      process.env.WEB_ORIGINS ||
      "http://localhost:3000,http://localhost:8081,http://127.0.0.1:3000,http://127.0.0.1:8081"
    ).split(","),
    allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key"],
    methods: ["GET", "POST", "PATCH", "DELETE"],
  });
  const buckets = new Map<string, { count: number; until: number }>();
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (
      req.method === "POST" &&
      (req.path.startsWith("/auth") || req.path === "/bookings")
    ) {
      const key = `${req.ip}:${req.path}`;
      let b = buckets.get(key);
      if (!b || b.until < Date.now()) {
        b = { count: 0, until: Date.now() + 60000 };
        buckets.set(key, b);
      }
      if (++b.count > 30)
        return res
          .status(429)
          .json({ message: "Слишком много запросов. Подождите минуту." });
      if (buckets.size > 10000)
        for (const [k, v] of buckets)
          if (v.until < Date.now()) buckets.delete(k);
    }
    next();
  });
  return app;
}
