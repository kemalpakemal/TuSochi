import { test, expect } from "@playwright/test";
test("приложение: возраст → каталог → заявка → ручное подтверждение → отмена", async ({
  page,
  browser,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.getByRole("button", { name: "Мне уже есть 18 лет" }).click();
  await expect(page.getByText("Что сегодня", { exact: true })).toBeVisible();
  await page.getByRole("tab", { name: "Профиль", exact: true }).click();
  await page.getByRole("button", { name: "Настройки", exact: true }).click();
  await page.getByRole("button", { name: "Тёмное", exact: true }).click();
  await page.getByRole("tab", { name: "Карта", exact: true }).click();
  await page.screenshot({
    path: "test-results/mobile-home.png",
    fullPage: true,
    scale: "css",
  });
  await page.getByRole("tab", { name: "Афиша", exact: true }).click();
  await page.getByRole("button", { name: "Поиск по афише" }).click();
  await page
    .getByRole("textbox", { name: "Поиск по событию, месту или артисту" })
    .fill("несуществующее");
  await expect(page.getByText("Пока тихо")).toBeVisible();
  await page
    .getByRole("textbox", { name: "Поиск по событию, месту или артисту" })
    .fill("");
  await page.getByRole("tab", { name: "Карта", exact: true }).click();
  await page
    .getByRole("button", { name: "Открыть Демо · Пульс", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Забронировать столик", exact: true })
    .click();
  await page
    .getByRole("checkbox", { name: "Мне уже исполнилось 18 лет" })
    .click();
  await page
    .getByRole("checkbox", { name: "Принимаю правила бронирования" })
    .click();
  await page
    .getByRole("checkbox", {
      name: "Согласен с демо-политикой обработки данных",
    })
    .click();
  const created = page.waitForResponse(
    (response) =>
      response.url().endsWith("/bookings") &&
      response.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "Отправить заявку", exact: true })
    .click();
  const booking = await (await created).json();
  await expect(
    page.getByText("Ожидает подтверждения", { exact: true }),
  ).toBeVisible();
  const staff = await browser.newPage();
  await staff.goto("http://localhost:3100/partner");
  await staff.getByLabel("Ключ доступа").fill("e2e-partner-local-only-key");
  await staff.getByRole("button", { name: "Войти", exact: true }).click();
  await staff
    .getByTestId(`booking-${booking.id}`)
    .getByRole("button", { name: "Подтвердить", exact: true })
    .click();
  await expect(staff.getByText("Изменения сохранены")).toBeVisible();
  await page.getByRole("button", { name: "Обновить статусы" }).click();
  await expect(page.getByText("Забронировано", { exact: true })).toBeVisible();
  await page.screenshot({
    path: "test-results/mobile-booking.png",
    fullPage: true,
    scale: "css",
  });
  await page
    .getByRole("button", { name: "Отменить заявку", exact: true })
    .click();
  await page.getByRole("button", { name: "Да, отменить заявку" }).click();
  await expect(
    page.getByText("Вы отменили заявку", { exact: true }),
  ).toBeVisible();
  await staff.close();
  expect(errors).toEqual([]);
});
test("район и дата с главной переходят в афишу и сохраняются при смене темы", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Мне уже есть 18 лет" }).click();
  await page.getByRole("button", { name: "Выбрать район: Весь Сочи" }).click();
  await page.getByRole("button", { name: "Хостинский", exact: true }).click();
  const district = page.getByRole("button", {
    name: "Выбрать район: Хостинский",
  });
  await expect(district).toHaveAttribute("aria-expanded", "false");
  await expect(
    page.getByRole("button", { name: "Открыть Демо · Высота", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Открыть Демо · Пульс", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Выбрать дату", exact: true }).click();
  const date = page.getByRole("textbox", { name: "Дата афиши (ГГГГ-ММ-ДД)" });
  await date.fill("2099-01-01");
  await page.getByRole("button", { name: /Включить .* тему/ }).click();
  await expect(date).toHaveValue("2099-01-01");
  await expect(district).toBeVisible();
  await page.getByRole("button", { name: "Все →" }).click();
  await expect(page.getByRole("tab", { name: "Афиша" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(date).toHaveValue("2099-01-01");
  await expect(page.getByText("Пока тихо", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Сегодня вечером", exact: true })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Открыть Демо · Выше облаков",
      exact: true,
    }),
  ).toBeVisible();
});
test("карта, пустые фильтры и кэш без сети", async ({ page, context }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Мне уже есть 18 лет" }).click();
  await page.getByRole("tab", { name: "Карта", exact: true }).click();
  await page.getByRole("button", { name: "Карта всех мест" }).click();
  await page.getByRole("button", { name: "На карте: Демо · Пульс" }).click();
  await page.getByRole("button", { name: "Моё местоположение" }).click();
  await expect(page.getByText(/Геолокация пока не подключена/)).toBeVisible();
  await context.setOffline(true);
  await page.getByRole("tab", { name: "Профиль", exact: true }).click();
  await page.getByRole("button", { name: "Мои брони" }).click();
  await expect(page.getByText(/Нет связи с сервером/)).toBeVisible();
  await page.getByRole("tab", { name: "Карта", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Открыть Демо · Пульс", exact: true }),
  ).toBeVisible();
  await context.setOffline(false);
});
test("публичные страницы: SSR, Open Graph, 404 и форма заявки", async ({
  page,
  request,
}) => {
  const r = await request.get("http://localhost:3100/events/night-1");
  expect(r.status()).toBe(200);
  const html = await r.text();
  expect(html).toContain("og:title");
  expect(html).toContain("og:image");
  expect(
    (await request.get("http://localhost:3100/venues/unknown-place")).status(),
  ).toBe(404);
  await page.setViewportSize({ width: 1365, height: 1000 });
  await page.goto("http://localhost:3100");
  await page.getByRole("combobox", { name: /Формат/ }).selectOption("dj");
  await expect(page.getByText("2 в афише")).toBeVisible();
  await page.getByRole("combobox", { name: /Формат/ }).selectOption("");
  await expect(page.getByText("8 в афише")).toBeVisible();
  await page.screenshot({
    path: "test-results/web-catalog.png",
    fullPage: true,
    scale: "css",
  });
  await page.goto("http://localhost:3100/venues/pulse");
  await page.getByRole("button", { name: "Забронировать столик" }).click();
  await page.getByLabel("Мне уже есть 18 лет").check();
  await page.getByLabel("Принимаю правила бронирования").check();
  await page.getByLabel("Принимаю демо-политику").check();
  await page.getByRole("button", { name: "Отправить заявку" }).click();
  await expect(
    page.getByText("Ожидает подтверждения", { exact: true }),
  ).toBeVisible();
});

test("заведение отправляет событие в модерацию, администратор публикует его", async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("http://localhost:3100");
  await page.getByRole("link", { name: "Для заведений" }).click();
  await expect(page).toHaveURL(/partner\/events$/);
  await page.getByLabel("Ключ доступа").fill("e2e-partner-local-only-key");
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await page.getByRole("button", { name: "Добавить мероприятие" }).click();
  await page
    .getByLabel("Выбрать фото мероприятия")
    .setInputFiles([
      "packages/tokens/photos/stage.jpg",
      "packages/tokens/photos/dancefloor.jpg",
    ]);
  await expect(page.getByAltText("Фото мероприятия 2")).toBeVisible();
  await page.getByLabel("Название", { exact: true }).fill("Вечер винила");
  await page
    .getByLabel("Описание", { exact: true })
    .fill("Вечер джаза и виниловых пластинок у моря.");
  await page.getByLabel("Есть согласие на публикацию демо-контента").check();
  await page.getByRole("button", { name: "Отправить на модерацию" }).click();
  await expect(page.getByRole("status")).toHaveText(
    "Мероприятие отправлено на модерацию",
  );
  const title = "Демо · Вечер винила";
  const card = page.locator(".staff-event").filter({ hasText: title });
  await expect(card).toContainText("На проверке");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.setViewportSize({ width: 1100, height: 780 });
  await page.screenshot({ path: "test-results/venue-panel.png" });
  const catalog = async () =>
    (await (await request.get("http://localhost:4100/catalog")).json())
      .events as { name: string }[];
  expect((await catalog()).some((e) => e.name === title)).toBe(false);
  await page.goto("http://localhost:3100/admin");
  await page.getByLabel("Ключ доступа").fill("e2e-admin-local-only-key");
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await page
    .locator(".card")
    .filter({ has: page.getByRole("heading", { name: title, exact: true }) })
    .getByRole("button", { name: "Опубликовано" })
    .click();
  await expect
    .poll(async () => (await catalog()).some((e) => e.name === title))
    .toBe(true);

  await page.goto("http://localhost:3100/partner");
  await page.getByRole("button", { name: "Редактировать профиль" }).click();
  await page
    .getByLabel("Выбрать фото заведения")
    .setInputFiles("packages/tokens/photos/lounge.jpg");
  await expect(page.getByAltText("Фото заведения")).toBeVisible();
  await page.getByLabel("Тип заведения").fill("Джаз-клуб");
  await page.getByRole("button", { name: "Отправить на модерацию" }).click();
  await expect(page.getByRole("status")).toContainText("Изменения сохранены");
  const login = await request.post("http://localhost:4100/auth/staff", {
    data: { role: "admin", secret: "e2e-admin-local-only-key" },
  });
  const { token } = await login.json();
  const approved = await request.post(
    "http://localhost:4100/admin/venues/venue-1/moderate",
    {
      headers: { Authorization: "Bearer " + token },
      data: { status: "approved", reason: "Фото площадки проверено" },
    },
  );
  expect(approved.ok()).toBe(true);
  await expect
    .poll(async () =>
      (
        await (await request.get("http://localhost:4100/catalog")).json()
      ).venues.some((v: { kind: string }) => v.kind === "Джаз-клуб"),
    )
    .toBe(true);
  const data = await (
    await request.get("http://localhost:4100/catalog")
  ).json();
  const event = data.events.find((e: { name: string }) => e.name === title);
  const venue = data.venues.find((v: { id: string }) => v.id === event.venueId);
  expect(event.photos).toHaveLength(2);
  expect(venue.photos).toHaveLength(1);
  expect(event.photos).not.toContain(venue.photos[0]);
  await page.goto("http://localhost:3100/events/" + event.slug);
  for (const src of [...event.photos, ...venue.photos]) {
    await expect(
      page
        .locator("img")
        .filter({ visible: true })
        .evaluateAll(
          (images, url) => images.some((el) => el.getAttribute("src") === url),
          src,
        ),
    ).resolves.toBe(true);
  }
  await page.goto("/");
  await page.getByRole("button", { name: "Мне уже есть 18 лет" }).click();
  await page.getByRole("tab", { name: "Афиша" }).click();
  await page.getByRole("button", { name: "Поиск по афише" }).click();
  await page
    .getByRole("textbox", { name: "Поиск по событию, месту или артисту" })
    .fill("Вечер винила");
  await page
    .getByRole("button", { name: "Открыть " + title })
    .click({ timeout: 15000 });
  await expect(page.getByText("Фото 1 из 2")).toBeVisible();
  await page.getByRole("button", { name: "Следующее фото" }).click();
  await expect(page.getByText("Фото 2 из 2")).toBeVisible();
  await page.screenshot({ path: "test-results/ios-event.png", scale: "css" });
  await page.getByText("О заведении", { exact: true }).scrollIntoViewIfNeeded();
  await expect(page.getByText(/Джаз-клуб/)).toBeVisible();
  await page.screenshot({ path: "test-results/ios-venue.png", scale: "css" });
  await page.goto("http://localhost:3100/partner/events");
  await page.getByRole("button", { name: "Сегодня", exact: true }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await page.screenshot({
    path: "test-results/photos-today.png",
    scale: "css",
    fullPage: true,
  });
});
