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
  api,
  ApiError,
  loadMobileCatalogCache,
  loadMobileQrCache,
  mobileSession,
} from "./api";
import {
  BOOKING_STATUS_LABELS,
  buildYandexNavigatorUrl,
  buildYandexWebRouteUrl,
  filterMobileEvents,
  formatDateRu,
  formatTimeRu,
  hoursSummary,
  isVenueOpenNow,
  moscowDate,
  SOCHI_DISTRICTS,
  type MobileBooking,
  type MobileBusiness,
  type MobileCatalog,
  type MobileEvent,
  type MobileQrPass,
  type MobileVenue,
} from "./sochi";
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
import { QrMatrix } from "./QrMatrix";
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
  const [theme, setTheme] = useState<"system" | "dark" | "light">("dark");
  const [age, setAge] = useState<boolean | null>(null);
  const dark = theme === "system" ? system !== "light" : theme === "dark";
  const c = dark ? themes.dark : themes.light;

  const [tab, setTab] = useState<Tab>("home");
  const [stack, setStack] = useState<Screen[]>([]);
  const [catalog, setCatalog] = useState<MobileCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [userPhone, setUserPhone] = useState("");
  const [qrPasses, setQrPasses] = useState<MobileQrPass[]>([]);
  const [activeDetailQr, setActiveDetailQr] = useState<MobileQrPass | null>(
    null,
  );
  const [business, setBusiness] = useState<MobileBusiness | null>(null);

  const [userCoords, setUserCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);

  const [filterMode, setFilterMode] = useState<
    "now" | "tonight" | "date" | "all"
  >("tonight");
  const [filterDate, setFilterDate] = useState(() => moscowDate());
  const [filterCategory, setFilterCategory] = useState<string | undefined>();
  const [filterDistrict, setFilterDistrict] = useState<string | undefined>();
  const [filterQ, setFilterQ] = useState("");
  const [pageSize, setPageSize] = useState(6);
  const [selected, setSelected] = useState<string>();

  const [bookings, setBookings] = useState<MobileBooking[]>([]);
  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookingError, setBookingError] = useState("");
  const [expanded, setExpanded] = useState<number>();
  const [cancelConfirm, setCancelConfirm] = useState<number>();
  const [actionBusy, setActionBusy] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);

  const [favorites, setFavorites] = useState<string[]>([]);
  const [homeMode, setHomeMode] = useState<"now" | "tonight" | "date">(
    "tonight",
  );
  const [homeDate, setHomeDate] = useState(() => moscowDate());
  const [now, setNow] = useState(() => new Date());
  const [showDistrict, setShowDistrict] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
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

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await api.catalog(userCoords);
      setCatalog(data);
      setOffline(false);
    } catch (e) {
      setError((e as Error).message);
      setOffline(e instanceof ApiError && e.status === 0);
    } finally {
      setLoading(false);
    }
  }, [userCoords]);

  const refreshAccount = useCallback(async () => {
    if (!signedInEmail) {
      setBookings([]);
      setBusiness(null);
      const cachedQr = await loadMobileQrCache();
      setQrPasses(cachedQr);
      return;
    }
    setBookingLoading(true);
    setBookingError("");
    try {
      const cab = await api.cabinet();
      setDisplayName(cab.user.displayName);
      setUserPhone(cab.user.phone || "");
      setBookings(cab.bookings);
      setQrPasses(cab.qrPasses.filter((q) => q.status === "active"));
      const favKeys = cab.favorites.items.map(
        (i) => `${i.entityType}:${i.entityId}`,
      );
      setFavorites(favKeys);
      await AsyncStorage.setItem("favorites-v2", JSON.stringify(favKeys));

      if (cab.employee) {
        const biz = await api.businessDashboard().catch(() => null);
        setBusiness(biz);
      } else {
        setBusiness(null);
      }
    } catch (e) {
      setBookingError((e as Error).message);
      const cachedQr = await loadMobileQrCache();
      setQrPasses(cachedQr);
    } finally {
      setBookingLoading(false);
    }
  }, [signedInEmail]);

  useEffect(() => {
    const unsub = mobileSession.subscribe((u) => {
      setSignedInEmail(u?.email ?? null);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const [ageRaw, themeRaw, favRaw, cachedCat, cachedQr] =
          await Promise.all([
            AsyncStorage.getItem("age"),
            AsyncStorage.getItem("theme"),
            AsyncStorage.getItem("favorites-v2"),
            loadMobileCatalogCache(),
            loadMobileQrCache(),
          ]);
        setAge(ageRaw === "true");
        if (themeRaw && ["system", "dark", "light"].includes(themeRaw)) {
          setTheme(themeRaw as typeof theme);
        }
        if (cachedCat) setCatalog(cachedCat);
        if (cachedQr.length) setQrPasses(cachedQr);
        if (favRaw) setFavorites(JSON.parse(favRaw));
      } catch {
        setAge(false);
      }
      void refresh();
    })();
  }, [refresh]);

  useEffect(() => {
    if (age) void refreshAccount();
  }, [age, signedInEmail, refreshAccount]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        setNow(new Date());
        void refresh();
        if (age && signedInEmail) void refreshAccount();
      }
    });
    return () => sub.remove();
  }, [age, signedInEmail, refresh, refreshAccount]);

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
    setActiveDetailQr(null);
    setNotice("");
  }

  function selectTab(next: Tab) {
    setTab(next);
    setStack([]);
    setNotice("");
    setShowDistrict(next === "map");
    setNow(new Date());
  }

  async function toggleFavorite(kind: "venue" | "event", numericId: number) {
    const key = `${kind}:${numericId}`;
    const next = favorites.includes(key)
      ? favorites.filter((v) => v !== key)
      : [...favorites, key];
    setFavorites(next);
    await AsyncStorage.setItem("favorites-v2", JSON.stringify(next));
    if (signedInEmail) {
      await api.toggleFavorite(kind, numericId).catch(() => {});
    }
  }

  async function handleIssueQr(venue: MobileVenue, event?: MobileEvent) {
    if (!signedInEmail) {
      selectTab("profile");
      setNotice("Войдите в аккаунт в Профиле, чтобы получить QR-код «Я иду».");
      return;
    }
    setActionBusy(true);
    try {
      const pass = await api.issueQrPass(
        venue.numericId,
        event?.numericId,
        {
          venueName: venue.name,
          venueSlug: venue.slug,
          eventName: event?.name ?? null,
        },
      );
      setActiveDetailQr(pass);
      setQrPasses((prev) => [pass, ...prev.filter((p) => p.id !== pass.id)]);
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setActionBusy(false);
    }
  }

  async function bookingAction(
    id: number,
    a: "cancel_guest" | "accept_alternative",
  ) {
    if (actionBusy) return;
    setActionBusy(true);
    setBookingError("");
    try {
      await api.bookingAction(id, a);
      setCancelConfirm(undefined);
      await refreshAccount();
    } catch (e) {
      setBookingError((e as Error).message);
    } finally {
      setActionBusy(false);
    }
  }

  async function removeData() {
    setActionBusy(true);
    try {
      await api.deleteAccount();
      setBookings([]);
      setFavorites([]);
      setQrPasses([]);
      setDeleteConfirm(false);
      setNotice("Аккаунт и локальные данные удалены.");
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setActionBusy(false);
    }
  }

  const openURL = (url: string, fallbackUrl?: string) => {
    void Linking.openURL(url).catch(() => {
      if (fallbackUrl) {
        void Linking.openURL(fallbackUrl).catch(() =>
          setNotice("Не удалось открыть приложение для этого действия"),
        );
      } else {
        setNotice("Не удалось открыть приложение для этого действия");
      }
    });
  };

  function requestGeo() {
    const geo = (
      globalThis as unknown as {
        navigator?: {
          geolocation?: {
            getCurrentPosition: (
              ok: (pos: {
                coords: { latitude: number; longitude: number };
              }) => void,
              err: () => void,
            ) => void;
          };
        };
      }
    ).navigator?.geolocation;

    if (!geo) {
      setShowDistrict(true);
      setNotice("Геолокация недоступна — выберите район Сочи вручную.");
      return;
    }
    geo.getCurrentPosition(
      (pos) => {
        setUserCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setNotice("Расстояния обновлены по вашей текущей геопозиции.");
      },
      () => {
        setShowDistrict(true);
        setNotice("Разрешите доступ к геопозиции или выберите район Сочи.");
      },
    );
  }

  const venue = (id: string) => catalog?.venues.find((v) => v.id === id);
  const eventList = catalog
    ? filterMobileEvents(
        catalog.events,
        catalog.venues,
        {
          mode: filterMode,
          date: filterDate,
          category: filterCategory,
          district: filterDistrict,
          q: filterQ,
        },
        now,
      )
    : [];

  const venueList =
    catalog?.venues.filter(
      (v) => !filterDistrict || v.district === filterDistrict,
    ) || [];

  const homeEvents = catalog
    ? filterMobileEvents(
        catalog.events,
        catalog.venues,
        {
          mode: homeMode,
          date: homeDate,
          district: filterDistrict,
        },
        now,
      )
    : [];

  const homeVenues = venueList.filter(
    (v) =>
      homeEvents.some((e) => e.venueId === v.id) &&
      (homeMode !== "now" || isVenueOpenNow(v.hours, v.openNow, now)),
  );

  const sharedURL = (path: string) => {
    const webOrigin =
      process.env.EXPO_PUBLIC_WEB_URL ||
      (Platform.OS === "web" && typeof window !== "undefined"
        ? window.location.origin
        : "http://localhost:3000");
    return `${webOrigin}${path}`;
  };

  const share = (path: string) =>
    void Share.share({ message: sharedURL(path), url: sharedURL(path) }).catch(
      () => setNotice("Не удалось поделиться ссылкой"),
    );

  const renderEvent = (item: MobileEvent) => (
    <EventCard
      key={item.id}
      item={item}
      compact={tab === "events"}
      venue={venue(item.venueId)}
      saved={favorites.includes(`event:${item.numericId}`)}
      onOpen={() => {
        void api.trackAnalytics("event_view", item.numericVenueId, item.numericId);
        navigate({ kind: "event", id: item.id });
      }}
      onFavorite={() => void toggleFavorite("event", item.numericId)}
    />
  );

  const renderVenue = (item: MobileVenue) => (
    <VenueCard
      key={item.id}
      item={item}
      onOpen={() => {
        void api.trackAnalytics("venue_view", item.numericId);
        navigate({ kind: "venue", id: item.id });
      }}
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
        active={!filterDistrict}
        onPress={() => {
          setFilterDistrict(undefined);
          setSelected(undefined);
          setShowDistrict(false);
        }}
      />
      {SOCHI_DISTRICTS.map((d) => (
        <Chip
          key={d}
          label={d}
          active={filterDistrict === d}
          onPress={() => {
            setFilterDistrict(d);
            setSelected(undefined);
            setShowDistrict(false);
          }}
        />
      ))}
    </ScrollView>
  );

  function renderBooking(item: MobileBooking) {
    const isExpanded = expanded === item.id;
    return (
      <Card key={item.id}>
        <StatusBadge
          status={item.status}
          label={BOOKING_STATUS_LABELS[item.status] ?? item.status}
        />
        <T size={19} weight="700">
          {item.venueName}
        </T>
        <View style={layout.row}>
          <Icon name="calendar" size={16} color={c.muted} />
          <T muted size={14}>
            {formatDateRu(item.visitAt)} · {formatTimeRu(item.visitAt)} ·
            гостей: {item.guests}
          </T>
        </View>
        {item.alternativeAt && (
          <T size={14}>
            Предложено время: {formatDateRu(item.alternativeAt)},{" "}
            {formatTimeRu(item.alternativeAt)}
          </T>
        )}
        <Button
          secondary
          small
          label={isExpanded ? "Скрыть историю" : "История заявки"}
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
                {BOOKING_STATUS_LABELS[h.status] ?? h.status}
              </T>
              <T size={12} muted>
                {formatDateRu(h.at)} {formatTimeRu(h.at)} · {h.reason}
              </T>
            </View>
          ))}
        {item.status === "alternative_proposed" && (
          <Button
            disabled={actionBusy}
            label="Согласиться на новое время"
            onPress={() => void bookingAction(item.id, "accept_alternative")}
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
                onPress={() => void bookingAction(item.id, "cancel_guest")}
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
  if (age === null) {
    body = <Skeleton />;
  } else if (!age) {
    body = (
      <Welcome
        onAccept={() => {
          setAge(true);
          void AsyncStorage.setItem("age", "true");
        }}
      />
    );
  } else if (screen) {
    if (screen.kind === "form") {
      const v = venue(screen.venueId);
      body = v ? (
        <BookingForm
          key={`${v.id}-${screen.eventId || ""}`}
          venue={v}
          event={catalog?.events.find((e) => e.id === screen.eventId)}
          defaultName={displayName}
          defaultPhone={userPhone}
          onSuccess={() => {
            void refreshAccount();
            selectTab("bookings");
            setNotice("Заявка отправлена. Статус появится здесь.");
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
              Маршрут в Яндекс Навигатор
            </T>
            <T size={22} weight="700">
              {destination.name}
            </T>
            <T muted>{destination.address}</T>
            <T size={13} muted>
              {destination.distanceKm} км · ~{destination.etaAutoMin} мин на авто
            </T>
            <Button
              label="В путь (Яндекс Навигатор)"
              icon="route"
              onPress={() => {
                void api.trackAnalytics("route_click", destination.numericId);
                openURL(
                  buildYandexNavigatorUrl(
                    userCoords,
                    destination.latitude,
                    destination.longitude,
                  ),
                  buildYandexWebRouteUrl(
                    userCoords,
                    destination.latitude,
                    destination.longitude,
                  ),
                );
              }}
            />
            <Button
              secondary
              label="Открыть в системных картах"
              onPress={() =>
                openURL(
                  Platform.OS === "ios"
                    ? `maps://?daddr=${destination.latitude},${destination.longitude}`
                    : Platform.OS === "android"
                      ? `geo:${destination.latitude},${destination.longitude}?q=${destination.latitude},${destination.longitude}`
                      : buildYandexWebRouteUrl(
                          userCoords,
                          destination.latitude,
                          destination.longitude,
                        ),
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
    } else if (detailVenue) {
      const v = detailVenue;
      const e = detailEvent;
      const isFav = e
        ? favorites.includes(`event:${e.numericId}`)
        : favorites.includes(`venue:${v.numericId}`);
      const shownQr =
        activeDetailQr ||
        qrPasses.find(
          (p) =>
            p.venueSlug === v.slug && (!e || p.eventName === e.name),
        ) ||
        null;

      const isEventExpired = Boolean(e && Date.parse(e.endsAt) <= Date.now());

      body = (
        <View style={layout.stack}>
          <View>
            {e ? (
              <EventGallery
                key={e.id}
                artwork={e.numericId}
                photos={e.coverPhoto ? [e.coverPhoto] : []}
              />
            ) : (
              <Artwork index={5} photo={v.coverPhoto} height={240} />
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
                label={isFav ? "Убрать из избранного" : "В избранное"}
                selected={isFav}
                onPress={() =>
                  void toggleFavorite(
                    e ? "event" : "venue",
                    e ? e.numericId : v.numericId,
                  )
                }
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
            {e ? `${e.categoryLabel.toUpperCase()} · 18+` : `${v.kind.toUpperCase()} · ${v.district}`}
          </T>
          <T size={26} weight="700">
            {e?.name || v.name}
          </T>

          <Button
            disabled={actionBusy || isEventExpired}
            label={
              isEventExpired
                ? "Мероприятие завершено"
                : actionBusy
                  ? "Формируем QR…"
                  : shownQr
                    ? "Обновить QR-код «Я иду»"
                    : "Я иду · Получить QR-код"
            }
            onPress={() => void handleIssueQr(v, e)}
          />

          {shownQr && (
            <Card>
              <T size={16} weight="700" style={{ textAlign: "center" }}>
                Ваш QR-билет для входа
              </T>
              <QrMatrix value={shownQr.shortCode} size={172} />
              <T weight="700" style={{ textAlign: "center" }}>
                {shownQr.shortCode}
              </T>
              <T size={12} muted style={{ textAlign: "center" }}>
                Сохранён на устройстве · действует до{" "}
                {formatDateRu(shownQr.expiresAt)}{" "}
                {formatTimeRu(shownQr.expiresAt)}
              </T>
            </Card>
          )}

          <T size={15}>{e?.description || v.description}</T>

          <Card>
            <View style={layout.row}>
              <Icon name="calendar" size={20} color={c.link} />
              <T size={14}>
                {e
                  ? `${formatDateRu(e.startsAt)}, ${formatTimeRu(e.startsAt)} — ${formatTimeRu(e.endsAt)} (МСК)`
                  : `График ${hoursSummary(v.hours)} · МСК`}
              </T>
            </View>
            <View style={layout.row}>
              <Icon name="pin" size={20} color={c.link} />
              <T size={14} muted>
                {v.address} ({v.distanceKm} км)
              </T>
            </View>
          </Card>

          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button
                secondary
                icon="phone"
                label="Позвонить"
                disabled={!v.phone}
                onPress={() => {
                  if (!v.phone) {
                    setNotice("Телефон площадки не указан.");
                    return;
                  }
                  void api.trackAnalytics("call_click", v.numericId, e?.numericId);
                  openURL(`tel:${v.phone.replace(/[^\d+]/g, "")}`);
                }}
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

          {!e &&
            catalog?.events
              .filter((item) => item.venueId === v.id)
              .map(renderEvent)}
        </View>
      );
    } else {
      body = (
        <Empty
          title="Карточка недоступна"
          body="Вернитесь в каталог и обновите список."
        />
      );
    }
  } else if (tab === "home") {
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
            onRecenter={requestGeo}
            onExpand={() => selectTab("map")}
          />
        ) : loading ? (
          <Skeleton />
        ) : (
          <Empty
            title="Не удалось загрузить"
            body={error || "Проверьте подключение к интернету"}
            action={{ label: "Повторить", run: () => void refresh() }}
          />
        )}

        <View style={[layout.row, { justifyContent: "space-between" }]}>
          <View style={{ gap: 2 }}>
            <T size={23} weight="700">
              {homeMode === "now" ? "Открыто сейчас" : "Сегодня в Сочи"}
            </T>
            <T size={12} muted>
              {homeEvents.length} событий · {filterDistrict || "Весь Сочи"}
            </T>
          </View>
          <Button
            secondary
            small
            label="Вся афиша →"
            onPress={() => {
              setFilterMode(homeMode);
              setFilterDate(homeDate);
              selectTab("events");
            }}
          />
        </View>

        {homeEvents.length
          ? homeEvents.slice(0, pageSize).map(renderEvent)
          : catalog && (
              <Empty
                title="Сейчас тихо"
                body="Переключите режим на «Сегодня вечером» или «Ближайшие»."
                action={{
                  label: "Все ближайшие",
                  run: () => {
                    setFilterMode("all");
                    selectTab("events");
                  },
                }}
              />
            )}

        <View style={layout.section}>
          <T size={21} weight="700">
            Площадки Сочи
          </T>
          {venueList.map(renderVenue)}
        </View>
      </View>
    );
  } else if (tab === "events") {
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
        {(searchOpen || !!filterQ) && (
          <Field
            label="Поиск события, места или артиста"
            placeholder="DJ, караоке, бар…"
            value={filterQ}
            onChangeText={setFilterQ}
          />
        )}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
        >
          <Chip
            label="Все форматы"
            active={!filterCategory}
            onPress={() => setFilterCategory(undefined)}
          />
          {(catalog?.categories || []).map((x) => (
            <Chip
              key={x.slug}
              label={x.label}
              active={filterCategory === x.slug}
              onPress={() => setFilterCategory(x.slug)}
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
            label="Время / дата"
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
              {(
                [
                  { label: "Сейчас", mode: "now" },
                  { label: "Сегодня вечером", mode: "tonight" },
                  { label: "На дату", mode: "date" },
                  { label: "Ближайшие", mode: "all" },
                ] as const
              ).map((x) => (
                <Chip
                  key={x.mode}
                  label={x.label}
                  active={filterMode === x.mode}
                  onPress={() => setFilterMode(x.mode)}
                />
              ))}
            </ScrollView>
            {filterMode === "date" && (
              <Field
                label="Дата афиши (ГГГГ-ММ-ДД)"
                value={filterDate}
                onChangeText={setFilterDate}
                maxLength={10}
              />
            )}
          </View>
        )}

        {eventList.length
          ? eventList.slice(0, pageSize).map(renderEvent)
          : catalog && (
              <Empty
                title="Событий не найдено"
                body="Измените категорию, район или режим времени."
                action={{
                  label: "Сбросить фильтры",
                  run: () => {
                    setFilterMode("all");
                    setFilterCategory(undefined);
                    setFilterDistrict(undefined);
                    setFilterQ("");
                  },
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
      </View>
    );
  } else if (tab === "map") {
    body = (
      <View style={layout.stack}>
        <T size={28} weight="700">
          Карта мест Сочи
        </T>
        <DemoMap
          venues={venueList}
          selected={selected}
          onSelect={(v) => setSelected(v.id)}
          onRecenter={requestGeo}
        />
        {selected && venue(selected) && renderVenue(venue(selected)!)}
        {venueList.filter((v) => v.id !== selected).map(renderVenue)}
      </View>
    );
  } else if (tab === "bookings") {
    body = (
      <View style={layout.stack}>
        <T size={28} weight="700">
          Мои бронирования
        </T>
        <Button
          secondary
          small
          label={bookingLoading ? "Обновляем…" : "Обновить статусы"}
          disabled={bookingLoading}
          onPress={() => void refreshAccount()}
        />
        {bookingError ? (
          <T size={13} style={{ color: c.danger }}>
            {bookingError}
          </T>
        ) : null}
        {bookings.length ? (
          bookings.map(renderBooking)
        ) : (
          <Empty
            title="Заявок пока нет"
            body="Откройте заведение и забронируйте столик."
            action={{ label: "Выбрать место", run: () => selectTab("home") }}
          />
        )}
      </View>
    );
  } else if (tab === "favorites") {
    body = (
      <View style={layout.stack}>
        <T size={28} weight="700">
          Избранное
        </T>
        {catalog?.events
          .filter((e) => favorites.includes(`event:${e.numericId}`))
          .map(renderEvent)}
        {catalog?.venues
          .filter((v) => favorites.includes(`venue:${v.numericId}`))
          .map(renderVenue)}
        {!favorites.length && (
          <Empty
            title="Пока ничего не сохранено"
            body="Нажмите на сердце в карточке места или события."
            action={{ label: "В афишу", run: () => selectTab("events") }}
          />
        )}
      </View>
    );
  } else {
    body = (
      <Profile
        signedInEmail={signedInEmail}
        displayName={displayName}
        count={favorites.length}
        qrPasses={qrPasses}
        business={business}
        onSignInEmail={async (email, pass, register) => {
          if (register) await mobileSession.registerEmail(email, pass);
          else await mobileSession.signInEmail(email, pass);
        }}
        onSignInGoogleWeb={async () => {
          await mobileSession.signInGoogleWeb();
        }}
        onSignOut={() => mobileSession.signOut()}
        onVerifyQr={async (code) => {
          const res = await api.verifyQrPass(code);
          await refreshAccount();
          return `Визит подтверждён: ${res.guestName} (${res.eventName})`;
        }}
        onStaffBooking={async (id, action) => {
          await api.businessBookingAction(id, action);
          await refreshAccount();
        }}
        onFavorites={() => selectTab("favorites")}
        onBookings={() => selectTab("bookings")}
        onPartner={() => openURL(sharedURL("/partner"))}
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
  }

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
                    accessibilityLabel={`Выбрать район: ${filterDistrict || "Весь Сочи"}`}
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
                      {filterDistrict || "Сочи"}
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

          {notice ? (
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
          ) : null}

          {age && offline && catalog && (
            <View style={{ padding: 12, gap: 6, backgroundColor: c.warningBg }}>
              <T size={12} style={{ color: c.warning }}>
                Нет сети · показаны сохранённые афиша и активные QR-коды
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
                          ? refreshAccount()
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
                      padding: 14,
                      borderTopWidth: 1,
                      borderTopColor: c.border,
                      backgroundColor: c.surface,
                    }}
                  >
                    {detailVenue.acceptsBookings ? (
                      <Button
                        label="Забронировать столик"
                        onPress={() => {
                          if (!signedInEmail) {
                            selectTab("profile");
                            setNotice(
                              "Войдите в Профиль, чтобы забронировать столик.",
                            );
                            return;
                          }
                          navigate({
                            kind: "form",
                            venueId: detailVenue.id,
                            eventId: detailEvent?.id,
                          });
                        }}
                      />
                    ) : (
                      <T size={14} muted>
                        Заведение сейчас не принимает заявки на столик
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
