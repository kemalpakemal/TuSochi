import { describe, it, expect } from "vitest";
import {
  transitionBooking,
  transitionPublication,
  isOpenNow,
  visibleEvents,
  createDemoCatalog,
  catalogSchema,
  assertVisit,
  bookingInputSchema,
  DEMO_NAME,
  DEMO_PHONE,
  localDateTime,
  type BookingStatus,
  bookingStatuses,
  type BookingAction,
} from "./index";
describe("Бронирование", () => {
  it("только сотрудник подтверждает pending", () => {
    expect(transitionBooking("pending", "confirm", "partner")).toBe(
      "confirmed",
    );
    expect(() => transitionBooking("pending", "confirm", "guest")).toThrow();
    expect(() => transitionBooking("pending", "confirm", "admin")).toThrow();
  });
  it("альтернатива требует согласия гостя, затем подтверждения", () => {
    expect(transitionBooking("pending", "alternative", "partner")).toBe(
      "alternative_proposed",
    );
    expect(() =>
      transitionBooking("alternative_proposed", "confirm", "partner"),
    ).toThrow();
    expect(
      transitionBooking("alternative_proposed", "accept_alternative", "guest"),
    ).toBe("pending");
  });
  it.each<BookingStatus>([
    "declined",
    "cancelled_by_guest",
    "cancelled_by_venue",
    "completed",
    "no_show",
  ])("финальный статус %s неизменяем", (status) => {
    for (const action of [
      "confirm",
      "cancel_guest",
      "alternative",
      "complete",
    ] as const)
      expect(() => transitionBooking(status, action, "partner")).toThrow();
  });
  it("все пары статусов и действий отклоняют неподходящую роль", () => {
    for (const status of bookingStatuses)
      for (const action of [
        "confirm",
        "decline",
        "alternative",
        "cancel_venue",
        "complete",
        "no_show",
      ] as BookingAction[])
        expect(() => transitionBooking(status, action, "guest")).toThrow();
  });
  it("в демо не принимаются реальные контакты", () => {
    expect(
      bookingInputSchema.safeParse({
        venueId: "venue-1",
        visitAt: "2026-12-01T18:00:00Z",
        guests: 2,
        name: "Пользователь",
        phone: "+79999999999",
        ageConfirmed: true,
        rulesAccepted: true,
        privacyAccepted: true,
      }).success,
    ).toBe(false);
  });
});
describe("Московское время", () => {
  it("отклоняет несуществующую дату и некорректное время", () => {
    expect(() => localDateTime("2026-02-31", "20:00")).toThrow();
    expect(() => localDateTime("2026-12-01", "25:00")).toThrow();
  });
  const hours = [{ day: 1, open: 20 * 60, close: 3 * 60 }];
  it("после полуночи учитывает предыдущий день", () => {
    expect(isOpenNow(hours, new Date("2026-12-01T01:00:00+03:00"))).toBe(true);
    expect(isOpenNow(hours, new Date("2026-12-01T03:00:00+03:00"))).toBe(false);
  });
  it("учитывает переход воскресенье → понедельник", () => {
    expect(
      isOpenNow(
        [{ day: 0, open: 1200, close: 180 }],
        new Date("2026-11-30T01:00:00+03:00"),
      ),
    ).toBe(true);
  });
  it("ночное событие остаётся до фактического окончания", () => {
    const c = createDemoCatalog(new Date("2026-11-30T12:00:00+03:00"));
    expect(
      visibleEvents(
        c.events,
        c.venues,
        { mode: "now" },
        new Date("2026-12-01T01:00:00+03:00"),
      ),
    ).toHaveLength(6);
    expect(
      visibleEvents(
        c.events,
        c.venues,
        { mode: "now" },
        new Date("2026-12-01T03:00:00+03:00"),
      ),
    ).toHaveLength(0);
  });
  it("в вечерней афише после полуночи видны текущая ночь и предстоящий вечер", () => {
    const c = createDemoCatalog(new Date("2026-11-30T12:00:00+03:00"));
    const tonight = { mode: "tonight", date: "2099-01-01" } as const;
    const idsAt = (time: string) =>
      visibleEvents(
        c.events,
        c.venues,
        tonight,
        new Date(`2026-12-01T${time}+03:00`),
      ).map((e) => e.id);
    expect(idsAt("01:00:00")).toHaveLength(8);
    expect(idsAt("03:00:00").sort()).toEqual(["event-7", "event-8"]);
  });
  it("выбор даты ограничивает выдачу московскими сутками", () => {
    const now = new Date("2026-11-30T12:00:00+03:00");
    const c = createDemoCatalog(now);
    const onDate = (date: string) =>
      visibleEvents(c.events, c.venues, { mode: "date", date }, now);
    expect(onDate("2026-12-01")).toHaveLength(8);
    expect(onDate("2026-12-03")).toHaveLength(0);
  });
  it("скрывает неодобренные карточки и фильтрует по артисту", () => {
    const c = createDemoCatalog();
    c.venues[0].status = "hidden";
    expect(
      visibleEvents(c.events, c.venues).some((e) => e.venueId === "venue-1"),
    ).toBe(false);
    expect(
      visibleEvents(c.events, c.venues, { q: "несуществующее" }),
    ).toHaveLength(0);
  });
  it("проверяет время, число гостей и часы работы", () => {
    const now = new Date("2026-11-30T12:00:00+03:00"),
      c = createDemoCatalog(now);
    const input = {
      venueId: c.venues[0].id,
      visitAt: "2026-11-30T21:00:00+03:00",
      guests: 2,
      name: DEMO_NAME,
      phone: DEMO_PHONE,
      ageConfirmed: true,
      rulesAccepted: true,
      privacyAccepted: true,
      comment: "",
    } as const;
    expect(() => assertVisit(c.venues[0], undefined, input, now)).not.toThrow();
    expect(() =>
      assertVisit(c.venues[0], undefined, { ...input, guests: 12 }, now),
    ).toThrow();
    expect(() =>
      assertVisit(
        c.venues[0],
        undefined,
        { ...input, visitAt: "2026-12-01T10:00:00+03:00" },
        now,
      ),
    ).toThrow();
  });
});
it("демо-каталог соответствует общему контракту", () => {
  const c = catalogSchema.parse(createDemoCatalog());
  expect(c.venues).toHaveLength(6);
  expect(c.events).toHaveLength(8);
});
it("модерация требует отправки на проверку", () => {
  expect(() => transitionPublication("draft", "approved")).toThrow();
  expect(transitionPublication("pending_review", "approved")).toBe("approved");
});
