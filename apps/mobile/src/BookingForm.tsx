import { useState, useRef } from "react";
import { View, ScrollView, ImageBackground } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { loungePhoto } from "./photos";
import * as Crypto from "expo-crypto";
import { geometry } from "@tusochi/tokens";
import {
  DEMO_NAME,
  DEMO_PHONE,
  localDateTime,
  moscowDate,
  timeLabel,
  dateLabel,
  type Venue,
  type Event,
  type Booking,
  type BookingInput,
} from "@tusochi/shared";
import { api } from "./api";
import { T, Field, Button, Check, Card, Chip, useTheme } from "./ui";
export function BookingForm({
  venue,
  event,
  onSuccess,
}: {
  venue: Venue;
  event?: Event;
  onSuccess: (booking: Booking) => void;
}) {
  const c = useTheme();
  const [defaultVisit] = useState(() =>
    event
      ? new Date(
          Math.max(
            Date.parse(event.startsAt),
            Math.ceil((Date.now() + 15 * 60000) / (15 * 60000)) * 15 * 60000,
          ),
        )
      : new Date(
          localDateTime(moscowDate(new Date(Date.now() + 86400000)), "20:00"),
        ),
  );
  const defaultTime = timeLabel(defaultVisit.toISOString());
  const [date, setDate] = useState(moscowDate(defaultVisit)),
    [time, setTime] = useState(defaultTime),
    [guests, setGuests] = useState("2"),
    [comment, setComment] = useState<BookingInput["comment"]>("");
  const [age, setAge] = useState(false),
    [rules, setRules] = useState(false),
    [privacy, setPrivacy] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [key] = useState(() =>
    Array.from(Crypto.getRandomValues(new Uint8Array(16)), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join(""),
  );
  const submitting = useRef(false);
  async function submit() {
    if (submitting.current || !age || !rules || !privacy) return;
    setError("");
    if (!/^\d+$/.test(guests)) {
      setError("Укажите число гостей");
      return;
    }
    submitting.current = true;
    setBusy(true);
    try {
      const result = await api.book(
        {
          venueId: venue.id,
          eventId: event?.id,
          visitAt: localDateTime(date, time),
          guests: Number(guests),
          name: DEMO_NAME,
          phone: DEMO_PHONE,
          ageConfirmed: true,
          rulesAccepted: true,
          privacyAccepted: true,
          comment,
        },
        key,
      );
      onSuccess(result);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: geometry.gutter,
          gap: 16,
          paddingBottom: 24,
        }}
      >
        <ImageBackground
          accessible={false}
          source={venue.photos?.[0] ? { uri: venue.photos[0] } : loungePhoto}
          style={{
            minHeight: 172,
            justifyContent: "flex-end",
            borderRadius: 14,
            overflow: "hidden",
          }}
        >
          <LinearGradient
            colors={["transparent", "rgba(6,5,12,0.93)"]}
            style={{ padding: 14, paddingTop: 36, gap: 3 }}
          >
            <T size={24} weight="700" style={{ color: "#fff" }}>
              {venue.name.replace("Демо · ", "")}
            </T>
            <T size={13} style={{ color: "#E5DFE6" }}>
              {venue.kind} · {venue.district}
            </T>
          </LinearGradient>
        </ImageBackground>
        <T size={13} muted>
          {venue.address}
          {event ? ` · ${event.name}` : ""}
        </T>
        <View style={{ gap: 4 }}>
          <T size={16} weight="700">
            Дата визита
          </T>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            {[0, 1, 2].map((i) => {
              const d = new Date(defaultVisit.getTime() + i * 86400000),
                value = moscowDate(d);
              return (
                <Chip
                  key={value}
                  label={dateLabel(d.toISOString())}
                  active={date === value}
                  onPress={() => setDate(value)}
                />
              );
            })}
          </ScrollView>
          <Field
            label="Дата (ГГГГ-ММ-ДД)"
            value={date}
            onChangeText={setDate}
            maxLength={10}
          />
        </View>
        <View style={{ gap: 4 }}>
          <T size={16} weight="700">
            Время · МСК
          </T>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            {Array.from(
              new Set([defaultTime, "19:00", "20:00", "21:00", "22:00"]),
            )
              .sort()
              .map((t) => (
                <Chip
                  key={t}
                  label={t}
                  active={time === t}
                  onPress={() => setTime(t)}
                />
              ))}
          </ScrollView>
          <Field
            label="Время (МСК)"
            value={time}
            onChangeText={setTime}
            maxLength={5}
          />
        </View>
        <View style={{ gap: 4 }}>
          <T size={16} weight="700">
            Количество гостей
          </T>
          <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
            {[1, 2, 3, 4, 6, 8]
              .filter((n) => n <= venue.maxGuests)
              .map((n) => (
                <Chip
                  key={n}
                  label={`${n}`}
                  active={guests === String(n)}
                  onPress={() => setGuests(String(n))}
                />
              ))}
          </View>
          <Field
            label={`Количество гостей (1–${venue.maxGuests})`}
            value={guests}
            onChangeText={setGuests}
            keyboardType="number-pad"
            maxLength={2}
          />
        </View>
        <Card>
          <T size={13} muted>
            Тестовые контакты
          </T>
          <T weight="600">{DEMO_NAME}</T>
          <T>{DEMO_PHONE}</T>
          <T size={12} muted>
            Демо-данные: реальные контакты вводить не нужно.
          </T>
        </Card>
        <T weight="700">Пожелание</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {(["", "Тихая зона", "У окна", "Отмечаем праздник"] as const).map(
            (v) => (
              <Chip
                key={v}
                label={v || "Без пожеланий"}
                active={comment === v}
                onPress={() => setComment(v)}
              />
            ),
          )}
        </View>
        <Card>
          <T weight="700">До отправки заявки</T>
          <T size={14} muted>
            {venue.rules}
          </T>
          <T size={13} muted>
            Демо-политика: вымышленные контакты передаются сотруднику для
            ответа. Заявки привязаны к устройству. Удаление доступно в Профиле.
          </T>
        </Card>
        <View style={{ gap: 4 }}>
          <Check
            label="Мне уже исполнилось 18 лет"
            value={age}
            onChange={() => setAge(!age)}
          />
          <Check
            label="Принимаю правила бронирования"
            value={rules}
            onChange={() => setRules(!rules)}
          />
          <Check
            label="Согласен с демо-политикой обработки данных"
            value={privacy}
            onChange={() => setPrivacy(!privacy)}
          />
        </View>
      </ScrollView>
      <View
        testID="booking-sticky-action"
        style={{
          padding: 16,
          gap: 8,
          borderTopWidth: 1,
          borderTopColor: c.border,
          backgroundColor: c.surface,
        }}
      >
        {error && (
          <View accessibilityLiveRegion="polite">
            <T size={13} style={{ color: c.danger }}>
              {error}
            </T>
          </View>
        )}
        <Button
          label={busy ? "Отправляем…" : "Отправить заявку"}
          onPress={() => void submit()}
          disabled={busy || !age || !rules || !privacy}
        />
        <T size={11} muted style={{ textAlign: "center" }}>
          Бесплатно · подтверждение после ответа заведения
        </T>
      </View>
    </View>
  );
}
