import { Image, Pressable, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { geometry } from "@tusochi/tokens";
import {
  dateLabel,
  moscowDate,
  timeLabel,
  isOpenNow,
  hoursLabel,
  type Venue,
  type Event,
} from "@tusochi/shared";
import { T, Icon, IconButton, useTheme, layout } from "./ui";
import { eventPhoto } from "./photos";

export function VenueCard({
  item,
  onOpen,
}: {
  item: Venue;
  onOpen: () => void;
}) {
  const c = useTheme();
  const open = isOpenNow(item.hours);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Открыть ${item.name}`}
      onPress={onOpen}
      style={[
        layout.row,
        {
          padding: 9,
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.border,
          borderRadius: 14,
        },
      ]}
    >
      <Image
        source={item.photos?.[0] ? { uri: item.photos[0] } : eventPhoto(5)}
        accessible={false}
        style={{ width: 68, height: 68, borderRadius: 9 }}
      />
      <View style={{ flex: 1, gap: 3 }}>
        <T size={17} weight="700">
          {item.name.replace("Демо · ", "")}
        </T>
        <T muted size={12}>
          {item.kind} · {item.district}
        </T>
        <T size={12} style={{ color: open ? c.success : c.muted }}>
          {open ? "Открыто сейчас" : "Сейчас закрыто"}
          {item.hours[0] ? ` · ${hoursLabel(item.hours[0])}` : ""}
        </T>
      </View>
      <Icon name="right" size={16} color={c.muted} />
    </Pressable>
  );
}
export function EventCard({
  item,
  venue,
  saved,
  onOpen,
  onFavorite,
  compact = false,
}: {
  item: Event;
  venue?: Venue;
  saved: boolean;
  onOpen: () => void;
  onFavorite: () => void;
  compact?: boolean;
}) {
  const c = useTheme();
  const day =
    moscowDate(new Date(item.startsAt)) === moscowDate()
      ? "Сегодня"
      : dateLabel(item.startsAt);
  return (
    <View
      style={{
        borderRadius: geometry.cardRadius,
        overflow: "hidden",
        backgroundColor: "#100D17",
        borderWidth: 1,
        borderColor: c.border,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Открыть ${item.name}`}
        onPress={onOpen}
        style={{ minHeight: compact ? 144 : 200, justifyContent: "flex-end" }}
      >
        <Image
          accessible={false}
          source={
            item.photos?.[0]
              ? { uri: item.photos[0] }
              : eventPhoto(item.artwork)
          }
          resizeMode="cover"
          style={{ position: "absolute", width: "100%", height: "100%" }}
        />
        <LinearGradient
          colors={["rgba(3,3,8,0.04)", "rgba(3,3,8,0.05)", "rgba(3,3,8,0.96)"]}
          locations={[0, 0.35, 1]}
          style={StyleSheet.absoluteFill}
        />
        <View
          style={{
            position: "absolute",
            top: 10,
            left: 10,
            backgroundColor: c.primary,
            borderRadius: 8,
            paddingHorizontal: 9,
            paddingVertical: 4,
            flexDirection: "row",
            alignItems: "center",
            gap: 5,
          }}
        >
          <Icon name="calendar" size={13} color="#fff" />
          <T size={12} weight="700" style={{ color: "#fff" }}>
            {day}, {timeLabel(item.startsAt)}
          </T>
        </View>
        <View style={{ padding: 14, gap: 2 }}>
          <T size={compact ? 20 : 23} weight="700" style={{ color: "#fff" }}>
            {item.name.replace("Демо · ", "")}
          </T>
          <View style={layout.row}>
            <Icon name="pin" size={13} color="#FF539A" />
            <T size={13} style={{ color: "#EEE6ED" }}>
              {[venue?.name.replace("Демо · ", ""), venue?.district]
                .filter(Boolean)
                .join(" · ")}
            </T>
          </View>
        </View>
      </Pressable>
      <View style={{ position: "absolute", right: 5, top: 4 }}>
        <IconButton
          icon="heart"
          label={`${saved ? "Убрать из избранного" : "В избранное"}: ${item.name}`}
          selected={saved}
          onMedia
          onPress={onFavorite}
        />
      </View>
    </View>
  );
}
