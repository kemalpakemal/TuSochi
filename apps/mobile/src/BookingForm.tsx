import { useState, useRef } from "react";
import { View, ScrollView, ImageBackground } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import * as Crypto from "expo-crypto";
import { geometry } from "@tusochi/tokens";
import { loungePhoto } from "./photos";
import { api } from "./api";
import {
  formatDateRu,
  formatTimeRu,
  localMoscowToIso,
  moscowDate,
  type MobileEvent,
  type MobileVenue,
} from "./sochi";
import { T, Field, Button, Check, Card, Chip, useTheme } from "./ui";

export function BookingForm({
  venue,
  event,
  defaultName = "",
  defaultPhone = "",
  onSuccess,
}: {
  venue: MobileVenue;
  event?: MobileEvent;
  defaultName?: string;
  defaultPhone?: string;
  onSuccess: () => void;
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
          localMoscowToIso(
            moscowDate(new Date(Date.now() + 86400000)),
            "20:00",
          ),
        ),
  );
  const defaultTime = formatTimeRu(defaultVisit.toISOString());
  const [date, setDate] = useState(moscowDate(defaultVisit));
  const [time, setTime] = useState(defaultTime);
  const [guests, setGuests] = useState("2");
  const [guestName, setGuestName] = useState(defaultName);
  const [guestPhone, setGuestPhone] = useState(defaultPhone);
  const [comment, setComment] = useState("");
  const [age, setAge] = useState(false);
  const [rules, setRules] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [key] = useState(() =>
    Array.from(Crypto.getRandomValues(new Uint8Array(16)), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join(""),
  );
  const submitting = useRef(false);

  async function submit() {
    if (submitting.current || !age || !rules) return;
    setError("");
    if (!/^\d+$/.test(guests)) {
      setError("Укажите число гостей");
      return;
    }
    if (guestName.trim().length < 2 || guestPhone.trim().length < 6) {
      setError("Укажите имя и контактный телефон");
      return;
    }
    submitting.current = true;
    setBusy(true);
    try {
      await api.book(
        {
          venueId: venue.numericId,
          eventId: event?.numericId,
          visitAt: localMoscowToIso(date, time),
          guests: Number(guests),
          guestName: guestName.trim(),
          guestPhone: guestPhone.trim(),
          comment: comment.trim(),
        },
        key,
      );
      onSuccess();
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
          source={
            venue.coverPhoto.startsWith("http")
              ? { uri: venue.coverPhoto }
              : loungePhoto
          }
          style={{
            minHeight: 164,
            justifyContent: "flex-end",
            borderRadius: 14,
            overflow: "hidden",
          }}
        >
          <LinearGradient
            colors={["transparent", "rgba(7,9,15,0.93)"]}
            style={{ padding: 14, paddingTop: 36, gap: 3 }}
          >
            <T size={22} weight="700" style={{ color: "#FFFFFF" }}>
              {venue.name}
            </T>
            <T size={13} style={{ color: "#E2E8F0" }}>
              {venue.kind} · {venue.district}
            </T>
          </LinearGradient>
        </ImageBackground>

        <T size={13} muted>
          {venue.address}
          {event ? ` · ${event.name}` : ""}
        </T>

        <View style={{ gap: 6 }}>
          <T size={16} weight="700">
            Дата визита
          </T>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            {[0, 1, 2].map((i) => {
              const d = new Date(defaultVisit.getTime() + i * 86400000);
              const value = moscowDate(d);
              return (
                <Chip
                  key={value}
                  label={formatDateRu(d.toISOString())}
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

        <View style={{ gap: 6 }}>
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

        <Field
          label={`Количество гостей (1–${venue.maxGuests})`}
          value={guests}
          onChangeText={setGuests}
          keyboardType="number-pad"
          maxLength={2}
        />

        <Field
          label="Ваше имя"
          placeholder="Как к вам обращаться"
          value={guestName}
          onChangeText={setGuestName}
        />

        <Field
          label="Контактный телефон"
          placeholder="+7 (999) 000-00-00"
          keyboardType="phone-pad"
          value={guestPhone}
          onChangeText={setGuestPhone}
        />

        <Field
          label="Пожелание к столику"
          placeholder="Терраса, у сцены, день рождения"
          value={comment}
          onChangeText={setComment}
        />

        <Card>
          <T weight="700">Условия заведения</T>
          <T size={14} muted>
            {venue.rules || "Бронь подтверждается сотрудником заведения."}
          </T>
        </Card>

        <View style={{ gap: 4 }}>
          <Check
            label="Мне уже исполнилось 18 лет"
            value={age}
            onChange={() => setAge(!age)}
          />
          <Check
            label="Принимаю правила бронирования заведения"
            value={rules}
            onChange={() => setRules(!rules)}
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
        {error ? (
          <T size={13} style={{ color: c.danger }}>
            {error}
          </T>
        ) : null}
        <Button
          label={busy ? "Отправляем…" : "Отправить заявку"}
          onPress={() => void submit()}
          disabled={busy || !age || !rules}
        />
      </View>
    </View>
  );
}
