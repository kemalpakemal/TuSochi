import { useState } from "react";
import { Platform, Pressable, View } from "react-native";
import {
  formatDateRu,
  formatTimeRu,
  type MobileBusiness,
  type MobileQrPass,
} from "./sochi";
import { QrMatrix } from "./QrMatrix";
import { T, Icon, Chip, Button, Card, Field, layout, useTheme } from "./ui";

type ColorMode = "system" | "light" | "dark";

type Props = {
  signedInEmail: string | null;
  displayName: string;
  count: number;
  qrPasses: MobileQrPass[];
  business: MobileBusiness | null;
  onSignInEmail: (email: string, pass: string, register: boolean) => Promise<void>;
  onSignInGoogleWeb: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onVerifyQr: (code: string) => Promise<string>;
  onStaffBooking: (id: number, action: "confirm" | "decline") => Promise<void>;
  onFavorites: () => void;
  onBookings: () => void;
  onPartner: () => void;
  theme: ColorMode;
  chooseTheme: (value: ColorMode) => void;
  busy: boolean;
  confirmDelete: boolean;
  onDelete: () => void;
  onKeep: () => void;
  version: string;
};

export function Profile({
  signedInEmail,
  displayName,
  count,
  qrPasses,
  business,
  onSignInEmail,
  onSignInGoogleWeb,
  onSignOut,
  onVerifyQr,
  onStaffBooking,
  onFavorites,
  onBookings,
  onPartner,
  theme,
  chooseTheme,
  busy,
  confirmDelete,
  onDelete,
  onKeep,
  version,
}: Props) {
  const c = useTheme();
  const [settings, setSettings] = useState(false);
  const [staffOpen, setStaffOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [registerMode, setRegisterMode] = useState(false);
  const [authErr, setAuthErr] = useState("");
  const [qrCodeInput, setQrCodeInput] = useState("");
  const [scanMsg, setScanMsg] = useState("");
  const [scanErr, setScanErr] = useState("");

  async function submitAuth() {
    setAuthErr("");
    try {
      await onSignInEmail(email, password, registerMode);
      setPassword("");
    } catch (e) {
      setAuthErr((e as Error).message);
    }
  }

  async function submitScan() {
    if (!qrCodeInput.trim()) return;
    setScanMsg("");
    setScanErr("");
    try {
      const msg = await onVerifyQr(qrCodeInput.trim());
      setScanMsg(msg);
      setQrCodeInput("");
    } catch (e) {
      setScanErr((e as Error).message);
    }
  }

  return (
    <View style={layout.stack}>
      <T size={28} weight="700">
        Профиль
      </T>

      {signedInEmail ? (
        <Card>
          <View style={layout.row}>
            <View
              style={{
                padding: 12,
                borderRadius: 32,
                backgroundColor: c.raised,
                borderWidth: 1,
                borderColor: c.primary,
              }}
            >
              <Icon name="user" size={26} color={c.accentText} />
            </View>
            <View style={{ flex: 1 }}>
              <T size={19} weight="700">
                {displayName || "Гость TuSochi"}
              </T>
              <T size={13} muted>
                {signedInEmail} · 18+
              </T>
            </View>
          </View>
          <Button
            secondary
            small
            label="Выйти из аккаунта"
            onPress={() => void onSignOut()}
          />
        </Card>
      ) : (
        <Card>
          <T size={18} weight="700">
            Вход в аккаунт TuSochi
          </T>
          <T size={13} muted>
            Войдите, чтобы синхронизировать QR-проходки «Я иду», избранное,
            бронирования и режим сканера персонала.
          </T>
          {Platform.OS === "web" && (
            <Button
              label="Войти через Google"
              onPress={() => {
                setAuthErr("");
                void onSignInGoogleWeb().catch((e) =>
                  setAuthErr(
                    e instanceof Error
                      ? e.message
                      : "Не удалось выполнить вход через Google",
                  ),
                );
              }}
            />
          )}
          <Field
            label="Email"
            keyboardType="email-address"
            autoCapitalize="none"
            value={email}
            onChangeText={setEmail}
          />
          <Field
            label="Пароль"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />
          {authErr ? (
            <T size={13} style={{ color: c.danger }}>
              {authErr}
            </T>
          ) : null}
          <Button
            label={registerMode ? "Создать аккаунт" : "Войти по email"}
            onPress={() => void submitAuth()}
          />
          <Button
            secondary
            small
            label={
              registerMode
                ? "Уже есть аккаунт? Войти"
                : "Нет аккаунта? Регистрация"
            }
            onPress={() => setRegisterMode(!registerMode)}
          />
        </Card>
      )}

      {qrPasses.length > 0 && (
        <View style={{ gap: 10 }}>
          <T size={19} weight="700">
            Активные QR-проходки (доступны офлайн)
          </T>
          {qrPasses.map((p) => (
            <Card key={p.id}>
              <T size={16} weight="700">
                {p.venueName}
              </T>
              {p.eventName ? (
                <T size={13} muted>
                  {p.eventName}
                </T>
              ) : null}
              <QrMatrix value={p.shortCode} size={156} />
              <T weight="700" style={{ textAlign: "center" }}>
                {p.shortCode}
              </T>
              <T size={12} muted style={{ textAlign: "center" }}>
                Действует до {formatDateRu(p.expiresAt)}{" "}
                {formatTimeRu(p.expiresAt)} (МСК)
              </T>
            </Card>
          ))}
        </View>
      )}

      {business && (
        <Card>
          <View style={[layout.row, { justifyContent: "space-between" }]}>
            <View style={{ flex: 1 }}>
              <T size={17} weight="700">
                Режим персонала · {business.venue.name}
              </T>
              <T size={12} muted>
                Роль: {business.roleSlug}
              </T>
            </View>
            <Button
              small
              secondary={!staffOpen}
              label={staffOpen ? "Свернуть" : "Открыть сканер"}
              onPress={() => setStaffOpen(!staffOpen)}
            />
          </View>

          {staffOpen && (
            <View style={{ gap: 12, paddingTop: 6 }}>
              {business.permissions.includes("qr.scan") && (
                <View style={{ gap: 8 }}>
                  <Field
                    label="Проверить QR-код гостя (TS-XXXX)"
                    placeholder="TS-..."
                    autoCapitalize="characters"
                    value={qrCodeInput}
                    onChangeText={setQrCodeInput}
                  />
                  <Button
                    label="Подтвердить визит"
                    onPress={() => void submitScan()}
                  />
                  {scanMsg ? (
                    <T size={13} style={{ color: c.success }}>
                      {scanMsg}
                    </T>
                  ) : null}
                  {scanErr ? (
                    <T size={13} style={{ color: c.danger }}>
                      {scanErr}
                    </T>
                  ) : null}
                </View>
              )}

              {business.permissions.includes("booking.manage") && (
                <View style={{ gap: 8 }}>
                  <T size={15} weight="700">
                    Заявки на столик
                  </T>
                  {business.bookings
                    .filter((b) => b.status === "pending")
                    .slice(0, 5)
                    .map((b) => (
                      <View
                        key={b.id}
                        style={{
                          padding: 10,
                          borderRadius: 12,
                          backgroundColor: c.raised,
                          gap: 6,
                        }}
                      >
                        <T weight="600">
                          {b.guestName} · гостей: {b.guests}
                        </T>
                        <T size={12} muted>
                          {formatDateRu(b.visitAt)} {formatTimeRu(b.visitAt)} ·{" "}
                          {b.guestPhone}
                        </T>
                        <View style={{ flexDirection: "row", gap: 8 }}>
                          <View style={{ flex: 1 }}>
                            <Button
                              small
                              label="Подтвердить"
                              onPress={() =>
                                void onStaffBooking(b.id, "confirm")
                              }
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Button
                              small
                              secondary
                              label="Отклонить"
                              onPress={() =>
                                void onStaffBooking(b.id, "decline")
                              }
                            />
                          </View>
                        </View>
                      </View>
                    ))}
                </View>
              )}
            </View>
          )}
        </Card>
      )}

      <View style={{ gap: 8 }}>
        {(
          [
            { icon: "heart", label: "Избранное", run: onFavorites, count },
            { icon: "booking", label: "Мои брони", run: onBookings },
            {
              icon: "settings",
              label: "Настройки",
              run: () => setSettings(!settings),
            },
            { icon: "music", label: "TuSochi Business (веб)", run: onPartner },
          ] as const
        ).map((row) => (
          <Pressable
            key={row.label}
            accessibilityRole="button"
            accessibilityLabel={row.label}
            onPress={row.run}
            style={[
              layout.row,
              {
                paddingHorizontal: 14,
                minHeight: 52,
                backgroundColor: c.surface,
                borderWidth: 1,
                borderColor: c.border,
                borderRadius: 12,
              },
            ]}
          >
            <Icon name={row.icon} color={c.link} />
            <View style={{ flex: 1 }}>
              <T weight="600">{row.label}</T>
            </View>
            {"count" in row && <T muted>{row.count}</T>}
            <Icon name="right" size={15} color={c.muted} />
          </Pressable>
        ))}
      </View>

      {settings && (
        <>
          <T size={18} weight="700">
            Оформление
          </T>
          <View style={[layout.row, { flexWrap: "wrap" }]}>
            {(
              [
                { id: "system", label: "Как в системе" },
                { id: "dark", label: "Тёмное" },
                { id: "light", label: "Светлое" },
              ] as const
            ).map((t) => (
              <Chip
                key={t.id}
                label={t.label}
                active={theme === t.id}
                onPress={() => chooseTheme(t.id)}
              />
            ))}
          </View>
          {signedInEmail && (
            <Card>
              <T weight="700">Удаление аккаунта</T>
              <T size={14} muted>
                Удалит ваш профиль, активные QR-коды, избранное и историю броней.
              </T>
              <Button
                secondary
                disabled={busy}
                label={
                  confirmDelete
                    ? "Подтвердить удаление данных"
                    : "Удалить мой аккаунт"
                }
                onPress={onDelete}
              />
              {confirmDelete && (
                <Button secondary label="Оставить данные" onPress={onKeep} />
              )}
            </Card>
          )}
        </>
      )}

      <T size={12} muted style={{ textAlign: "center" }}>
        TuSochi Mobile · v{version}
      </T>
    </View>
  );
}
