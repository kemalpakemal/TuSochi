import { EventGallery } from "./EventGallery";
import { useCallback, useEffect, useState } from "react";
import {
  View,
  ScrollView,
  Pressable,
  useColorScheme,
  BackHandler,
  RefreshControl,
  Share,
  Linking,
  Platform,
  AppState,
  KeyboardAvoidingView,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { themes, geometry, type IconName } from "@tusochi/tokens";
import {
  categories,
  districts,
  visibleEvents,
  isOpenNow,
  hoursLabel,
  dateLabel,
  timeLabel,
  moscowDate,
  statusLabels,
  catalogSchema,
  bookingListSchema,
  type Catalog,
  type Venue,
  type Event,
  type Booking,
  type Filters,
  type BookingAction,
} from "@tusochi/shared";
import { api, ApiError } from "./api";
import {
  ThemeContext,
  T,
  Button,
  Chip,
  Card,
  Empty,
  Skeleton,
  Artwork,
  Field,
  layout,
  Icon,
  IconButton,
  TimeSegment,
  StatusBadge,
} from "./ui";
import { EventCard, VenueCard } from "./CatalogCards";
import { DemoMap } from "./MapView";
import { BookingForm } from "./BookingForm";
import { Welcome, Wordmark } from "./Welcome";
import { Profile } from "./Profile";
import appConfig from "../app.json";
type Tab = "home" | "events" | "map" | "bookings" | "favorites" | "profile";
type Screen =
  | { kind: "route" | "confirmation"; id: string }
  | { kind: "venue"; id: string }
  | { kind: "event"; id: string }
  | { kind: "form"; venueId: string; eventId?: string };
const tabs: { id: Tab; label: string; icon: IconName }[] = [
  { id: "home", label: "Карта", icon: "map" },
  { id: "events", label: "Афиша", icon: "calendar" },
  { id: "favorites", label: "Избранное", icon: "heart" },
  { id: "profile", label: "Профиль", icon: "user" },
];
export default function App() {
  return (
    <SafeAreaProvider>
      <TuSochi />
    </SafeAreaProvider>
  );
}
function TuSochi() {
  const system = useColorScheme();
  const [theme, setTheme] = useState<"system" | "dark" | "light">("dark"),
    [age, setAge] = useState<boolean | null>(null);
  const dark = theme === "system" ? system !== "light" : theme === "dark",
    c = dark ? themes.dark : themes.light;
  const [tab, setTab] = useState<Tab>("home"),
    [stack, setStack] = useState<Screen[]>([]),
    [catalog, setCatalog] = useState<Catalog | null>(null),
    [loading, setLoading] = useState(true),
    [offline, setOffline] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [filters, setFilters] = useState<Filters>({
      mode: "tonight",
      date: moscowDate(),
    }),
    [pageSize, setPageSize] = useState(6),
    [selected, setSelected] = useState<string>(),
    [bookings, setBookings] = useState<Booking[]>([]),
    [bookingLoading, setBookingLoading] = useState(false),
    [bookingError, setBookingError] = useState(""),
    [expanded, setExpanded] = useState<string>(),
    [cancelConfirm, setCancelConfirm] = useState<string>(),
    [actionBusy, setActionBusy] = useState(false),
    [deleteConfirm, setDeleteConfirm] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [homeMode, setHomeMode] = useState<"now" | "tonight" | "date">(
    "tonight",
  );
  const [homeDate, setHomeDate] = useState(() => moscowDate());
  const [now, setNow] = useState(() => new Date());
  const [showDistrict, setShowDistrict] = useState(false),
    [showFilters, setShowFilters] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const activeTab =
    tab === "map" ? "home" : tab === "bookings" ? "profile" : tab;
  function chooseTheme(value: "system" | "dark" | "light") {
    setTheme(value);
    void AsyncStorage.setItem("theme", value);
  }
  const screen = stack[stack.length - 1];
  const canChooseDistrict =
    age && !screen && (tab === "home" || tab === "events" || tab === "map");
  useEffect(() => {
    if (!catalog || !canChooseDistrict) return;
    // Расписание задано в минутах, события также могут начинаться и заканчиваться между ними.
    const time = now.getTime();
    let next = time - (time % 60000) + 60000;
    for (const event of catalog.events) {
      for (const boundary of [
        Date.parse(event.startsAt),
        Date.parse(event.endsAt),
      ]) {
        if (time < boundary && boundary < next) next = boundary;
      }
    }
    const timer = setTimeout(
      () => setNow(new Date()),
      Math.max(0, next - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [now, catalog, canChooseDistrict]);
  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await api.catalog();
      setCatalog(data);
      setOffline(false);
      await AsyncStorage.setItem("catalog", JSON.stringify(data));
    } catch (e) {
      setError((e as Error).message);
      setOffline(e instanceof ApiError && e.status === 0);
    } finally {
      setLoading(false);
    }
  }, []);
  const refreshBookings = useCallback(async () => {
    setBookingLoading(true);
    setBookingError("");
    try {
      const data = await api.bookings();
      setBookings(data);
      await AsyncStorage.setItem("bookings", JSON.stringify(data));
    } catch (e) {
      setBookingError((e as Error).message);
    } finally {
      setBookingLoading(false);
    }
  }, []);
  useEffect(() => {
    void (async () => {
      try {
        const values = await AsyncStorage.multiGet([
          "age",
          "theme",
          "catalog",
          "bookings",
          "favorites",
        ]);
        setAge(values[0][1] === "true");
        if (["system", "dark", "light"].includes(values[1][1] || ""))
          setTheme(values[1][1] as typeof theme);
        if (values[2][1])
          setCatalog(catalogSchema.parse(JSON.parse(values[2][1])));
        if (values[3][1])
          setBookings(bookingListSchema.parse(JSON.parse(values[3][1])));
        if (values[4][1]) setFavorites(JSON.parse(values[4][1]));
      } catch {
        setAge(false);
      }
      void refresh();
    })();
  }, [refresh]);
  useEffect(() => {
    if (tab === "bookings" && age) void refreshBookings();
  }, [tab, age, refreshBookings]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        setNow(new Date());
        void refresh();
        if (tab === "bookings" && age) void refreshBookings();
      }
    });
    return () => sub.remove();
  }, [tab, age, refresh, refreshBookings]);
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (stack.length) {
        setStack((s) => s.slice(0, -1));
        return true;
      }
      if (tab !== "home") {
        setTab(tab === "bookings" ? "profile" : "home");
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [stack.length, tab]);
  function navigate(next: Screen) {
    setStack((s) => [...s, next]);
    setNotice("");
  }
  function selectTab(next: Tab) {
    setTab(next);
    setStack([]);
    setNotice("");
    setShowDistrict(next === "map");
    setNow(new Date());
  }
  function filter(patch: Partial<Filters>) {
    if ("district" in patch) setSelected(undefined);
    setFilters((f) => ({ ...f, ...patch }));
    setPageSize(6);
  }
  async function favorite(id: string) {
    const next = favorites.includes(id)
      ? favorites.filter((v) => v !== id)
      : [...favorites, id];
    setFavorites(next);
    await AsyncStorage.setItem("favorites", JSON.stringify(next));
  }
  async function action(id: string, a: BookingAction) {
    if (actionBusy) return;
    setActionBusy(true);
    setBookingError("");
    try {
      await api.action(id, a);
      setCancelConfirm(undefined);
      await refreshBookings();
    } catch (e) {
      setBookingError((e as Error).message);
    } finally {
      setActionBusy(false);
    }
  }
  async function removeData() {
    setActionBusy(true);
    try {
      await api.remove();
      await AsyncStorage.multiRemove(["bookings", "favorites", "age"]);
      setBookings([]);
      setFavorites([]);
      setAge(false);
      setDeleteConfirm(false);
      setNotice("Демо-заявки удалены");
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setActionBusy(false);
    }
  }
  const openURL = (url: string) =>
    void Linking.openURL(url).catch(() =>
      setNotice("Не удалось открыть приложение для этого действия"),
    );
  const venue = (id: string) => catalog?.venues.find((v) => v.id === id);
  const eventList = catalog
    ? visibleEvents(catalog.events, catalog.venues, filters, now)
    : [];
  const venueList =
    catalog?.venues.filter(
      (v) => !filters.district || v.district === filters.district,
    ) || [];
  const sharedURL = (path: string) =>
    `${process.env.EXPO_PUBLIC_WEB_URL || "http://localhost:3000"}${path}`;
  const share = (path: string) =>
    void Share.share({ message: sharedURL(path), url: sharedURL(path) }).catch(
      () => setNotice("Не удалось поделиться ссылкой"),
    );
  const homeEvents = catalog
    ? visibleEvents(
        catalog.events,
        catalog.venues,
        {
          mode: homeMode,
          date: homeDate,
          district: filters.district,
        },
        now,
      )
    : [];
  const homeVenues = venueList.filter(
    (v) =>
      homeEvents.some((e) => e.venueId === v.id) &&
      (homeMode !== "now" || isOpenNow(v.hours, now)),
  );
  const geoNotice = () => {
    setShowDistrict(true);
    setNotice("Геолокация пока не подключена. Выберите район вручную.");
  };
  function chooseDistrict(district?: string) {
    filter({ district });
    setShowDistrict(false);
    setNotice("");
  }
  const renderEvent = (item: Event) => (
    <EventCard
      key={item.id}
      item={item}
      compact={tab === "events"}
      venue={venue(item.venueId)}
      saved={favorites.includes(item.id)}
      onOpen={() => navigate({ kind: "event", id: item.id })}
      onFavorite={() => void favorite(item.id)}
    />
  );
  const renderVenue = (item: Venue) => (
    <VenueCard
      key={item.id}
      item={item}
      onOpen={() => navigate({ kind: "venue", id: item.id })}
    />
  );
  const districtChips = (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8 }}
    >
      <Chip
        label="Весь Сочи"
        active={!filters.district}
        onPress={() => chooseDistrict()}
      />
      {districts.map((d) => (
        <Chip
          key={d}
          label={d}
          active={filters.district === d}
          onPress={() => chooseDistrict(d)}
        />
      ))}
    </ScrollView>
  );
  function renderBooking(item: Booking) {
    const isExpanded = expanded === item.id;
    return (
      <Card key={item.id}>
        <StatusBadge status={item.status} label={statusLabels[item.status]} />
        <T size={20} weight="700">
          {venue(item.venueId)?.name || "Заведение"}
        </T>
        <View style={layout.row}>
          <Icon name="calendar" size={16} color={c.muted} />
          <T muted size={14}>
            {dateLabel(item.visitAt)} · {timeLabel(item.visitAt)} · гостей:{" "}
            {item.guests}
          </T>
        </View>
        {item.status === "confirmed" && (
          <Button
            secondary
            small
            label="Подтверждение брони"
            onPress={() => navigate({ kind: "confirmation", id: item.id })}
          />
        )}
        {item.alternativeAt && (
          <T size={14}>
            Предлагают {dateLabel(item.alternativeAt)},{" "}
            {timeLabel(item.alternativeAt)}
          </T>
        )}
        <Button
          secondary
          small
          label={isExpanded ? "Скрыть историю" : "Детали и история"}
          onPress={() => setExpanded(isExpanded ? undefined : item.id)}
        />
        {isExpanded &&
          item.history.map((h, i) => (
            <View
              key={`${h.at}-${i}`}
              style={{
                borderLeftWidth: 2,
                borderLeftColor: c.borderStrong,
                paddingLeft: 12,
                gap: 4,
              }}
            >
              <T size={14} weight="600">
                {statusLabels[h.status]}
              </T>
              <T size={12} muted>
                {dateLabel(h.at)} {timeLabel(h.at)} ·{" "}
                {h.actor === "partner" ? "Сотрудник" : "Гость"}
              </T>
              <T size={13} muted>
                {h.reason}
              </T>
            </View>
          ))}
        {item.status === "alternative_proposed" && (
          <Button
            disabled={actionBusy}
            label="Согласиться на новое время"
            onPress={() => void action(item.id, "accept_alternative")}
          />
        )}
        {["pending", "confirmed", "alternative_proposed"].includes(
          item.status,
        ) &&
          (cancelConfirm === item.id ? (
            <View style={layout.stack}>
              <T>Отменить эту заявку?</T>
              <Button
                disabled={actionBusy}
                label="Да, отменить заявку"
                onPress={() => void action(item.id, "cancel_guest")}
              />
              <Button
                secondary
                label="Сохранить заявку"
                onPress={() => setCancelConfirm(undefined)}
              />
            </View>
          ) : (
            <Button
              secondary
              small
              label="Отменить заявку"
              onPress={() => setCancelConfirm(item.id)}
            />
          ))}
      </Card>
    );
  }
  const detailEvent =
    screen?.kind === "event"
      ? catalog?.events.find((e) => e.id === screen.id)
      : undefined;
  const detailVenue =
    screen && (screen.kind === "venue" || screen.kind === "event")
      ? venue(detailEvent?.venueId || screen.id)
      : undefined;
  let body;
  if (age === null) body = <Skeleton />;
  else if (!age)
    body = (
      <Welcome
        onAccept={() => {
          setAge(true);
          void AsyncStorage.setItem("age", "true");
        }}
      />
    );
  else if (screen) {
    if (screen.kind === "form") {
      const v = venue(screen.venueId);
      body = v ? (
        <BookingForm
          key={`${v.id}-${screen.eventId || ""}`}
          venue={v}
          event={catalog?.events.find((e) => e.id === screen.eventId)}
          onSuccess={(b) => {
            setBookings((prev) => [b, ...prev.filter((x) => x.id !== b.id)]);
            selectTab("bookings");
            setNotice("Заявка отправлена. Статус можно проверить здесь.");
          }}
        />
      ) : (
        <Empty
          title="Карточка недоступна"
          body="Обновите каталог и попробуйте ещё раз."
        />
      );
    } else if (screen.kind === "route") {
      const destination = venue(screen.id);
      body = destination ? (
        <View style={layout.stack}>
          <DemoMap
            venues={[destination]}
            selected={destination.id}
            onSelect={() => navigate({ kind: "venue", id: destination.id })}
          />
          <Card>
            <T size={13} muted>
              Пункт назначения
            </T>
            <T size={25} weight="700">
              {destination.name.replace("Демо · ", "")}
            </T>
            <T muted>{destination.address}</T>
            <T size={13} muted>
              Схема демо-мест. Маршрут и время в пути покажет навигатор.
            </T>
            <Button
              label="В путь"
              icon="route"
              onPress={() =>
                openURL(
                  Platform.OS === "ios"
                    ? `maps://?daddr=${destination.latitude},${destination.longitude}`
                    : Platform.OS === "android"
                      ? `geo:${destination.latitude},${destination.longitude}?q=${destination.latitude},${destination.longitude}`
                      : `https://yandex.ru/maps/?rtext=~${destination.latitude},${destination.longitude}`,
                )
              }
            />
          </Card>
        </View>
      ) : (
        <Empty
          title="Место недоступно"
          body="Вернитесь в каталог и выберите заведение."
        />
      );
    } else if (screen.kind === "confirmation") {
      const booking = bookings.find((b) => b.id === screen.id);
      const place = booking && venue(booking.venueId);
      body =
        booking && booking.status === "confirmed" ? (
          <View style={{ gap: 20, paddingVertical: 32 }}>
            <View
              style={{
                alignSelf: "center",
                padding: 18,
                borderWidth: 3,
                borderColor: c.success,
                backgroundColor: c.successBg,
                borderRadius: 48,
              }}
            >
              <Icon name="check" size={40} color={c.success} />
            </View>
            <T size={29} weight="700" style={{ textAlign: "center" }}>
              Стол забронирован!
            </T>
            <Card>
              <T size={21} weight="700">
                {place?.name || "Заведение"}
              </T>
              <T>
                {dateLabel(booking.visitAt)} · {timeLabel(booking.visitAt)} МСК
              </T>
              <T>Гостей: {booking.guests}</T>
              {place && <T muted>{place.address}</T>}
            </Card>
            <Button label="Готово" onPress={() => selectTab("bookings")} />
          </View>
        ) : (
          <Empty
            title="Подтверждение недоступно"
            body="Проверьте текущий статус в списке броней."
          />
        );
    } else if (detailVenue) {
      const v = detailVenue,
        e = detailEvent;
      const id = e?.id || v.id;
      body = (
        <View style={layout.stack}>
          <View>
            {e ? (
              <EventGallery
                key={e.id}
                artwork={e.artwork}
                photos={e.photos ?? []}
              />
            ) : (
              <Artwork index={5} photo={v.photos?.[0]} height={258} />
            )}
            <View
              style={{
                position: "absolute",
                top: 10,
                right: 10,
                flexDirection: "row",
                gap: 6,
              }}
            >
              <IconButton
                icon="heart"
                onMedia
                label={
                  favorites.includes(id)
                    ? "Убрать из избранного"
                    : "Сохранить в избранное"
                }
                selected={favorites.includes(id)}
                onPress={() => void favorite(id)}
              />
              <IconButton
                icon="share"
                onMedia
                label="Поделиться"
                onPress={() =>
                  share(e ? `/events/${e.slug}` : `/venues/${v.slug}`)
                }
              />
            </View>
          </View>
          <T size={12} muted>
            ДЕМО · {e ? "СОБЫТИЕ · 18+" : v.kind.toUpperCase()}
          </T>
          <T size={28} weight="700">
            {(e?.name || v.name).replace("Демо · ", "")}
          </T>
          {e && (
            <Button
              secondary
              small
              label={v.name}
              onPress={() => navigate({ kind: "venue", id: v.id })}
            />
          )}
          <T size={18} weight="700">
            {e ? "О событии" : "О заведении"}
          </T>
          <T size={15}>{e?.description || v.description}</T>
          <Card>
            <View style={layout.row}>
              <Icon name="calendar" size={20} color={c.link} />
              <T size={14}>
                {e
                  ? `${dateLabel(e.startsAt)}, ${timeLabel(e.startsAt)} — ${dateLabel(e.endsAt)}, ${timeLabel(e.endsAt)} (МСК)`
                  : v.hours[0]
                    ? `График ${hoursLabel(v.hours[0])} · МСК`
                    : "Уточните часы работы"}
              </T>
            </View>
            <View style={layout.row}>
              <Icon name="pin" size={20} color={c.link} />
              <T size={14} muted>
                {v.address}
              </T>
            </View>
            {e && (
              <>
                <View style={layout.row}>
                  <Icon name="music" size={20} color={c.link} />
                  <T size={14}>{e.artist}</T>
                </View>
                <View style={layout.row}>
                  <Icon name="info" size={20} color={c.link} />
                  <T size={14}>{e.entryInfo} · 18+</T>
                </View>
              </>
            )}
          </Card>
          <View style={[layout.row, { justifyContent: "space-between" }]}>
            <T size={18} weight="700">
              Где встречаемся
            </T>
            <Button
              secondary
              small
              label="На карте"
              onPress={() => {
                selectTab("map");
                filter({ district: v.district });
                setSelected(v.id);
              }}
            />
          </View>
          <DemoMap
            venues={[v]}
            selected={v.id}
            compact
            onSelect={() => {
              selectTab("map");
              filter({ district: v.district });
              setSelected(v.id);
            }}
          />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button
                secondary
                icon="phone"
                label="Позвонить"
                onPress={() =>
                  setNotice(
                    "Это демо-заведение: тестовый номер не принимает звонки.",
                  )
                }
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                variant="secondary"
                icon="route"
                label="Маршрут"
                onPress={() => navigate({ kind: "route", id: v.id })}
              />
            </View>
          </View>
          {e && (
            <Card>
              <T weight="700">О заведении</T>
              {renderVenue(v)}
              <T muted size={14}>
                {v.description}
              </T>
            </Card>
          )}
          <Card>
            <T weight="700">Условия бронирования</T>
            <T muted size={14}>
              {v.rules}
            </T>
          </Card>
          {!e &&
            catalog?.events
              .filter((item) => item.venueId === v.id)
              .map(renderEvent)}
        </View>
      );
    } else
      body = (
        <Empty
          title="Карточка недоступна"
          body="Возможно, публикация скрыта. Вернитесь в каталог."
        />
      );
  } else if (tab === "home")
    body = (
      <View style={layout.stack}>
        <View style={layout.row}>
          <View style={{ flex: 1 }}>
            <TimeSegment value={homeMode} onChange={setHomeMode} />
          </View>
          <IconButton
            icon="calendar"
            label="Выбрать дату"
            selected={homeMode === "date"}
            onPress={() => setHomeMode("date")}
          />
        </View>
        {homeMode === "date" && (
          <Field
            label="Дата афиши (ГГГГ-ММ-ДД)"
            value={homeDate}
            onChangeText={setHomeDate}
            maxLength={10}
          />
        )}
        {catalog ? (
          <DemoMap
            compact
            venues={homeVenues}
            selected={selected}
            onSelect={(v) => {
              setSelected(v.id);
              navigate({ kind: "venue", id: v.id });
            }}
            onRecenter={geoNotice}
            onExpand={() => selectTab("map")}
          />
        ) : loading ? (
          <Skeleton />
        ) : (
          <Empty
            title="Не удалось загрузить"
            body={error || "Проверьте соединение"}
            action={{ label: "Повторить", run: () => void refresh() }}
          />
        )}
        <View style={[layout.row, { justifyContent: "space-between" }]}>
          <View style={{ gap: 2 }}>
            <T size={24} weight="700">
              {homeMode === "date" ? "События на дату" : "Что сегодня"}
            </T>
            <T size={12} muted>
              {homeEvents.length} событий · {filters.district || "Весь Сочи"}
            </T>
          </View>
          <Button
            secondary
            small
            label="Все →"
            onPress={() => {
              filter({
                mode: homeMode,
                date: homeDate,
                q: undefined,
                category: undefined,
              });
              setShowFilters(homeMode === "date");
              selectTab("events");
            }}
          />
        </View>
        {homeEvents.length
          ? homeEvents.slice(0, pageSize).map(renderEvent)
          : catalog && (
              <Empty
                title="Пока тихо"
                body="Посмотрите ближайшие даты — ваш вечер ещё впереди."
                action={{
                  label: "Все ближайшие",
                  run: () => {
                    filter({ mode: "all", q: undefined, category: undefined });
                    selectTab("events");
                  },
                }}
              />
            )}
        {homeEvents.length > pageSize && (
          <Button
            secondary
            label="Показать ещё"
            onPress={() => setPageSize((n) => n + 6)}
          />
        )}
        <View style={layout.section}>
          <T size={22} weight="700">
            Места с характером
          </T>
          {venueList.map(renderVenue)}
        </View>
      </View>
    );
  else if (tab === "events")
    body = (
      <View style={layout.stack}>
        <View style={[layout.row, { justifyContent: "space-between" }]}>
          <T size={28} weight="700">
            Афиша
          </T>
          <IconButton
            icon="search"
            label="Поиск по афише"
            selected={searchOpen}
            onPress={() => setSearchOpen(!searchOpen)}
          />
        </View>
        {(searchOpen || !!filters.q) && (
          <Field
            label="Поиск по событию, месту или артисту"
            placeholder="Что ищем сегодня?"
            value={filters.q || ""}
            onChangeText={(q) => filter({ q })}
          />
        )}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
        >
          <Chip
            label="Все форматы"
            active={!filters.category}
            onPress={() => filter({ category: undefined })}
          />
          {categories.map((x) => (
            <Chip
              key={x.id}
              label={x.label}
              active={filters.category === x.id}
              onPress={() => filter({ category: x.id })}
            />
          ))}
        </ScrollView>
        <View style={[layout.row, { justifyContent: "space-between" }]}>
          <T size={13} muted>
            {eventList.length} событий
          </T>
          <Button
            secondary
            small
            icon="calendar"
            label="Дата"
            onPress={() => setShowFilters(!showFilters)}
          />
        </View>
        {showFilters && (
          <View style={{ gap: 8 }}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              {[
                { label: "Сейчас", mode: "now" },
                { label: "Сегодня вечером", mode: "tonight" },
                { label: "Выбрать дату", mode: "date" },
                { label: "Ближайшие", mode: "all" },
              ].map((x) => (
                <Chip
                  key={x.mode}
                  label={x.label}
                  active={filters.mode === x.mode}
                  onPress={() => filter({ mode: x.mode as Filters["mode"] })}
                />
              ))}
            </ScrollView>
            {filters.mode === "date" && (
              <Field
                label="Дата афиши (ГГГГ-ММ-ДД)"
                value={filters.date}
                onChangeText={(date) => filter({ date })}
                maxLength={10}
              />
            )}
          </View>
        )}
        {loading && !catalog ? (
          <Skeleton />
        ) : !catalog ? (
          <Empty
            title="Не удалось загрузить"
            body={error || "Проверьте соединение"}
            action={{ label: "Повторить", run: () => void refresh() }}
          />
        ) : eventList.length ? (
          eventList.slice(0, pageSize).map(renderEvent)
        ) : (
          <Empty
            title="Пока тихо"
            body="Попробуйте другой формат, район или дату."
            action={{
              label: "Сбросить фильтры",
              run: () =>
                filter({
                  mode: "all",
                  q: undefined,
                  category: undefined,
                  district: undefined,
                }),
            }}
          />
        )}
        {eventList.length > pageSize && (
          <Button
            secondary
            label="Показать ещё"
            onPress={() => setPageSize((n) => n + 6)}
          />
        )}
        <Button
          secondary
          icon="calendar"
          label="Добавить мероприятие заведения"
          onPress={() => openURL(sharedURL("/partner/events"))}
        />
      </View>
    );
  else if (tab === "map")
    body = (
      <View style={layout.stack}>
        <T size={28} weight="700">
          Карта мест
        </T>
        <T muted size={14}>
          Выберите район и нажмите на метку.
        </T>
        <DemoMap
          venues={venueList}
          selected={selected}
          onSelect={(v) => setSelected(v.id)}
          onRecenter={geoNotice}
        />
        {selected && venue(selected) && renderVenue(venue(selected)!)}
        <T size={20} weight="700">
          Места в районе
        </T>
        {venueList.filter((v) => v.id !== selected).map(renderVenue)}
        {!venueList.length && (
          <Empty
            title="Мест пока нет"
            body="Попробуйте другой район или обновите каталог."
          />
        )}
      </View>
    );
  else if (tab === "bookings")
    body = (
      <View style={layout.stack}>
        <T size={28} weight="700">
          Твои планы
        </T>
        <T muted size={14}>
          Ответы заведений и детали будущих встреч.
        </T>
        <Button
          secondary
          small
          label={bookingLoading ? "Обновляем…" : "Обновить статусы"}
          disabled={bookingLoading}
          onPress={() => void refreshBookings()}
        />
        {bookingError && (
          <Card style={{ backgroundColor: c.dangerBg }}>
            <T size={14} style={{ color: c.danger }}>
              {bookingError}
            </T>
            <T size={13} muted>
              Сохранённые статусы могут быть неактуальны.
            </T>
          </Card>
        )}
        {bookingLoading && !bookings.length ? (
          <Skeleton />
        ) : bookings.length ? (
          bookings.map(renderBooking)
        ) : (
          <Empty
            title="Вечер ещё не спланирован"
            body="Выберите место и отправьте заявку на столик. Ответ появится здесь."
            action={{ label: "Найти своё место", run: () => selectTab("home") }}
          />
        )}
      </View>
    );
  else if (tab === "favorites")
    body = (
      <View style={layout.stack}>
        <T size={30} weight="700">
          Избранное
        </T>
        {catalog?.events
          .filter((e) => favorites.includes(e.id))
          .map(renderEvent)}
        {catalog?.venues
          .filter((v) => favorites.includes(v.id))
          .map(renderVenue)}
        {!catalog ||
        ![...catalog.events, ...catalog.venues].some((item) =>
          favorites.includes(item.id),
        ) ? (
          <Empty
            title="Пока ничего не сохранено"
            body="Нажмите на сердце в карточке места или события."
            action={{ label: "В афишу", run: () => selectTab("events") }}
          />
        ) : null}
      </View>
    );
  else
    body = (
      <Profile
        count={favorites.length}
        onFavorites={() => selectTab("favorites")}
        onBookings={() => selectTab("bookings")}
        onPartner={() => openURL(sharedURL("/partner/events"))}
        theme={theme}
        chooseTheme={chooseTheme}
        busy={actionBusy}
        confirmDelete={deleteConfirm}
        onDelete={() =>
          deleteConfirm ? void removeData() : setDeleteConfirm(true)
        }
        onKeep={() => setDeleteConfirm(false)}
        version={appConfig.expo.version}
      />
    );
  const form = age && screen?.kind === "form";
  return (
    <ThemeContext.Provider value={c}>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
        <StatusBar style={dark ? "light" : "dark"} />
        <View
          testID="app-shell"
          style={{
            flex: 1,
            width: "100%",
            maxWidth: geometry.maxWidth,
            alignSelf: "center",
          }}
        >
          {age && (
            <View
              style={{
                paddingHorizontal: geometry.gutter,
                minHeight: geometry.topbarHeight + 8,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                borderBottomWidth: 1,
                borderBottomColor: c.border,
              }}
            >
              {screen ? (
                <View style={layout.row}>
                  <IconButton
                    icon="back"
                    label="Назад"
                    onPress={() => setStack((s) => s.slice(0, -1))}
                  />
                  <T size={16} weight="700">
                    {form
                      ? "Бронирование"
                      : screen.kind === "route"
                        ? "Маршрут"
                        : screen.kind === "confirmation"
                          ? "Подтверждение"
                          : detailEvent
                            ? "Событие"
                            : "Заведение"}
                  </T>
                </View>
              ) : (
                <Wordmark />
              )}
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
              >
                {canChooseDistrict && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Выбрать район: ${filters.district || "Весь Сочи"}`}
                    aria-expanded={showDistrict}
                    onPress={() => setShowDistrict(!showDistrict)}
                    style={{
                      minHeight: 44,
                      paddingHorizontal: 6,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 5,
                    }}
                  >
                    <Icon name="pin" size={16} color={c.muted} />
                    <T size={12} muted>
                      {filters.district || "Сочи"}
                    </T>
                    <Icon name="down" size={12} color={c.muted} />
                  </Pressable>
                )}
                <IconButton
                  icon={dark ? "sun" : "moon"}
                  label={
                    dark ? "Включить светлую тему" : "Включить тёмную тему"
                  }
                  onPress={() => chooseTheme(dark ? "light" : "dark")}
                />
              </View>
            </View>
          )}
          {canChooseDistrict && showDistrict && (
            <View
              style={{ paddingHorizontal: geometry.gutter, paddingVertical: 4 }}
            >
              {districtChips}
            </View>
          )}
          {notice && (
            <View
              style={{
                paddingLeft: 16,
                paddingVertical: 4,
                paddingRight: 8,
                backgroundColor: c.infoBg,
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
              }}
            >
              <View style={{ flex: 1 }}>
                <T size={13} style={{ color: c.info }}>
                  {notice}
                </T>
              </View>
              <IconButton
                icon="close"
                label="Закрыть уведомление"
                onPress={() => setNotice("")}
              />
            </View>
          )}
          {age && (offline || error) && catalog && (
            <View style={{ padding: 12, gap: 8, backgroundColor: c.warningBg }}>
              <T size={12} style={{ color: c.warning }}>
                {offline ? "Нет сети · показаны сохранённые данные" : error}
              </T>
              <Button
                secondary
                small
                label="Повторить загрузку"
                onPress={() => void refresh()}
              />
            </View>
          )}
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
          >
            {form || !age ? (
              body
            ) : (
              <>
                <ScrollView
                  key={`${tab}-${screen?.kind || ""}-${screen && "id" in screen ? screen.id : ""}`}
                  keyboardShouldPersistTaps="handled"
                  contentContainerStyle={{
                    padding: geometry.gutter,
                    paddingBottom: 24,
                    gap: 16,
                  }}
                  refreshControl={
                    <RefreshControl
                      refreshing={tab === "bookings" ? bookingLoading : loading}
                      onRefresh={() =>
                        void (tab === "bookings"
                          ? refreshBookings()
                          : refresh())
                      }
                      tintColor={c.primary}
                    />
                  }
                >
                  {body}
                </ScrollView>
                {age && screen && detailVenue && (
                  <View
                    testID="detail-sticky-action"
                    style={{
                      padding: 16,
                      borderTopWidth: 1,
                      borderTopColor: c.border,
                      backgroundColor: c.surface,
                    }}
                  >
                    {detailVenue.acceptsBookings ? (
                      <Button
                        label="Забронировать столик"
                        onPress={() =>
                          navigate({
                            kind: "form",
                            venueId: detailVenue.id,
                            eventId: detailEvent?.id,
                          })
                        }
                      />
                    ) : (
                      <T size={14} muted>
                        Заведение временно не принимает заявки
                      </T>
                    )}
                  </View>
                )}
              </>
            )}
          </KeyboardAvoidingView>
          {age && !screen && (
            <View
              testID="bottom-navigation"
              style={{
                flexDirection: "row",
                borderTopWidth: 1,
                borderTopColor: c.border,
                backgroundColor: c.surface,
                minHeight: geometry.bottomNavHeight,
                paddingVertical: 4,
              }}
            >
              {tabs.map((t) => (
                <Pressable
                  key={t.id}
                  accessibilityRole="tab"
                  accessibilityLabel={t.label}
                  aria-selected={activeTab === t.id}
                  onPress={() => selectTab(t.id)}
                  style={{
                    flex: 1,
                    minHeight: 56,
                    minWidth: 0,
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 4,
                  }}
                >
                  <Icon
                    name={t.icon}
                    size={21}
                    color={activeTab === t.id ? c.accentText : c.muted}
                  />
                  <T
                    size={10}
                    weight={activeTab === t.id ? "700" : "500"}
                    style={{
                      color: activeTab === t.id ? c.accentText : c.muted,
                      textAlign: "center",
                    }}
                  >
                    {t.label}
                  </T>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      </SafeAreaView>
    </ThemeContext.Provider>
  );
}
