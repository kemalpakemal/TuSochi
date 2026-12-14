import {
  categories,
  DEMO_PHONE,
  localDateTime,
  moscowDate,
  type Catalog,
  type Venue,
} from "./index";
// Воспроизводимые идентификаторы; даты сдвигаются относительно дня посева.
export function createDemoCatalog(now = new Date()): Catalog {
  const names = [
    "Демо · Пульс",
    "Демо · Луна",
    "Демо · Море",
    "Демо · Высота",
    "Демо · Голос",
    "Демо · Сад",
  ];
  const kinds = [
    "Музыкальный бар",
    "Ночной клуб",
    "Гастробар",
    "Концертная площадка",
    "Караоке",
    "Ресторан",
  ];
  const venues: Venue[] = names.map((name, i) => ({
    id: `venue-${i + 1}`,
    slug: ["pulse", "luna", "more", "height", "voice", "garden"][i],
    name,
    kind: kinds[i],
    district: [
      "Центральный",
      "Центральный",
      "Адлерский",
      "Хостинский",
      "Лазаревский",
      "Адлерский",
    ][i],
    address: `Сочи, Демо-набережная, ${i + 1} (вымышленный адрес)`,
    latitude: 43.58 + i * 0.012,
    longitude: 39.72 + i * 0.01,
    description: [
      "Место для долгих разговоров и музыки после заката. Мягкий свет, камерная сцена и ритм города.",
      "Ночные сеты, глубокий звук и танцы до первых солнечных лучей.",
      "Неспешный вечер с видом на воображаемое море и авторской кухней.",
    ][i % 3],
    phone: DEMO_PHONE,
    status: "approved",
    is_demo: true,
    acceptsBookings: i !== 3,
    maxGuests: 8,
    rules:
      "Демо-правила: отмена доступна до визита. При опоздании более 15 минут свяжитесь с заведением. Заявка требует ответа сотрудника.",
    hours: Array.from({ length: 7 }, (_, day) => ({
      day,
      open: 16 * 60,
      close: 4 * 60,
    })),
    checkedAt: now.toISOString(),
    contentConsent: true,
    artwork: i,
  }));
  const eventNames = [
    "Ритм черноморской ночи",
    "Луна в движении",
    "Джаз у моря",
    "Выше облаков",
    "Твой голос. Твой вечер.",
    "Вечер новых вкусов",
    "После полуночи",
    "Закатный грув",
  ];
  const events = eventNames.map((name, i) => {
    const offset = i >= 6 ? 1 : 0;
    const date = moscowDate(new Date(now.getTime() + offset * 86400000));
    const tomorrow = moscowDate(
      new Date(Date.parse(`${date}T12:00:00+03:00`) + 86400000),
    );
    return {
      id: `event-${i + 1}`,
      slug: `night-${i + 1}`,
      venueId: venues[i % 6].id,
      name: `Демо · ${name}`,
      description:
        "Тестовое событие TuSochi. Знакомимся с музыкой, местами и людьми города. Эта афиша создана для проверки приложения, мероприятие не проводится.",
      category: [
        "dj",
        "party",
        "live",
        "show",
        "karaoke",
        "food",
        "party",
        "dj",
      ][i],
      artist: ["Демо DJ Wave", "Демо Neon Duo", "Демо Jazz Trio"][i % 3],
      startsAt: localDateTime(date, i % 3 === 0 ? "20:00" : "19:00"),
      endsAt: localDateTime(tomorrow, "03:00"),
      ageLabel: "18+" as const,
      entryInfo: "Демо: вход свободный",
      status: "approved" as const,
      is_demo: true as const,
      artwork: i % 6,
      contentConsent: true,
    };
  });
  return { venues, events, categories, generatedAt: now.toISOString() };
}
