import { useState } from "react";
import { Pressable, View } from "react-native";
import { T, Icon, Chip, Button, Card, layout, useTheme } from "./ui";
type ColorMode = "system" | "light" | "dark";
type Props = {
  count: number;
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
  count,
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
  return (
    <View style={layout.stack}>
      <T size={30} weight="700">
        Профиль
      </T>
      <View style={{ alignItems: "center", gap: 6, paddingVertical: 18 }}>
        <View
          style={{
            padding: 18,
            borderRadius: 50,
            backgroundColor: c.raised,
            borderWidth: 2,
            borderColor: c.link,
          }}
        >
          <Icon name="user" size={38} color={c.link} />
        </View>
        <T size={23} weight="700">
          Демо-гость
        </T>
        <T size={13} muted>
          Гость · 18+
        </T>
      </View>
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
            { icon: "music", label: "Для заведений", run: onPartner },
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
          <Card>
            <T weight="700">Данные этого устройства</T>
            <T size={14} muted>
              Удаление очистит ваши демо-заявки и избранное.
            </T>
            <Button
              secondary
              disabled={busy}
              label={
                confirmDelete
                  ? "Подтвердить удаление данных"
                  : "Удалить мои данные"
              }
              onPress={onDelete}
            />
            {confirmDelete && (
              <Button secondary label="Оставить данные" onPress={onKeep} />
            )}
          </Card>
        </>
      )}
      <T size={12} muted style={{ textAlign: "center" }}>
        Тестовая сборка {version} · TuSochi
      </T>
    </View>
  );
}
