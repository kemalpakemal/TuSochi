import { Image, Pressable, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { geometry } from "@tusochi/tokens";
import {
  formatDateRu,
  formatTimeRu,
  hoursSummary,
  moscowDate,
  type MobileEvent,
  type MobileVenue,
} from "./sochi";
import { T, Icon, IconButton, useTheme, layout } from "./ui";
import { eventPhoto } from "./photos";

function resolveImageSource(photo?: string, fallbackIndex = 0) {
  if (photo && photo.startsWith("http")) {
    return { uri: photo };
  }
  return eventPhoto(fallbackIndex);
}

export function VenueCard({
  item,
  onOpen,
}: {
  item: MobileVenue;
  onOpen: () => void;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Открыть ${item.name}`}
      onPress={onOpen}
      style={[
        layout.row,
        {
          padding: 10,
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.border,
          borderRadius: 16,
        },
      ]}
    >
      <Image
        source={resolveImageSource(item.coverPhoto, 5)}
        accessible={false}
        style={{ width: 68, height: 68, borderRadius: 10 }}
      />
      <View style={{ flex: 1, gap: 3 }}>
        <T size={17} weight="700">
          {item.name}
        </T>
        <T muted size={12}>
          {item.kind} · {item.district} · {item.distanceKm} км
        </T>
        <T size={12} style={{ color: item.openNow ? c.success : c.warning }}>
          {item.openNow ? "Открыто сейчас" : "Закрыто сейчас"} ·{" "}
          {hoursSummary(item.hours)}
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
  item: MobileEvent;
  venue?: MobileVenue;
  saved: boolean;
  onOpen: () => void;
  onFavorite: () => void;
  compact?: boolean;
}) {
  const c = useTheme();
  const day =
    moscowDate(new Date(item.startsAt)) === moscowDate()
      ? "Сегодня"
      : formatDateRu(item.startsAt);

  return (
    <View
      style={{
        borderRadius: geometry.cardRadius,
        overflow: "hidden",
        backgroundColor: "#0B0E17",
        borderWidth: 1,
        borderColor: c.border,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Открыть ${item.name}`}
        onPress={onOpen}
        style={{ minHeight: compact ? 148 : 204, justifyContent: "flex-end" }}
      >
        <Image
          accessible={false}
          source={resolveImageSource(item.coverPhoto, item.numericId)}
          resizeMode="cover"
          style={{ position: "absolute", width: "100%", height: "100%" }}
        />
        <LinearGradient
          colors={["rgba(7,9,15,0.05)", "rgba(7,9,15,0.2)", "rgba(7,9,15,0.95)"]}
          locations={[0, 0.38, 1]}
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
          <Icon name="calendar" size={13} color="#FFFFFF" />
          <T size={12} weight="700" style={{ color: "#FFFFFF" }}>
            {day}, {formatTimeRu(item.startsAt)}
          </T>
        </View>
        <View style={{ padding: 14, gap: 3 }}>
          <T size={compact ? 19 : 22} weight="700" style={{ color: "#FFFFFF" }}>
            {item.name}
          </T>
          <View style={layout.row}>
            <Icon name="pin" size={13} color="#FF6AA3" />
            <T size={13} style={{ color: "#E2E8F0" }}>
              {[venue?.name || item.venueName, venue?.district || item.venueDistrict]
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
