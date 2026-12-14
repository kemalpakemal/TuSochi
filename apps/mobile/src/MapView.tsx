import { View, Pressable } from "react-native";
import Svg, { Path, G } from "react-native-svg";
import type { Venue } from "@tusochi/shared";
import { T, Icon, IconButton, useTheme } from "./ui";

// Локальная схема демонстрационного побережья. Координаты гостя не запрашиваются.
export interface MapProviderProps {
  venues: Venue[];
  selected?: string;
  onSelect: (venue: Venue) => void;
  compact?: boolean;
  onRecenter?: () => void;
  onExpand?: () => void;
}
const coast =
  "M-15 216 C40 198 61 203 89 185 S129 176 149 155 S180 141 201 120 S239 108 272 92 S284 73 323 62 S375 39 418 31 S477 9 530-5";
const lanes = [
  "M12 180 Q42 164 72 168 T127 149 L154 127 182 124 201 106 233 100 252 85 270 85 294 64 324 58 362 37 390 35 420 24 462 10",
  "M34 1l14 22-4 30 17 13 3 35 16 22-7 32 19 26",
  "M80-12l6 27 24 10-1 35 24 25-6 28 24 23 10 24",
  "M145-9l-8 22 17 24-5 19 22 25-2 23 20 24",
  "M195-9l18 27-9 23 27 17-11 20 12 23",
  "M254-5l14 17-9 21 24 23-5 19",
  "M320-5l-10 21 17 12-6 25",
  "M0 72l30-4 23-18 29 9 23-15 35 7 28-17 26 3 18-21 27 5 31-23",
  "M-4 116l26 3 24-17 26 4 25-17 31 5 22-19 31 3 24-20",
  "M0 147l23 6 24-15 37-3 15-19 31 2 24-17",
];
export function DemoMap({
  venues,
  selected,
  onSelect,
  compact = false,
  onRecenter,
  onExpand,
}: MapProviderProps) {
  const c = useTheme();
  return (
    <View
      testID="discovery-map"
      style={{
        height: compact ? 164 : 336,
        borderRadius: 14,
        overflow: "hidden",
        backgroundColor: "#101B27",
        borderColor: "#253447",
        borderWidth: 1,
      }}
    >
      <Svg
        accessible={false}
        width="100%"
        height="100%"
        viewBox="0 0 480 210"
        preserveAspectRatio="none"
      >
        <Path d={coast + " L520 240H-15Z"} fill="#091525" />
        <G fill="none" stroke="#283547" strokeWidth={1.2}>
          {lanes.map((d, i) => (
            <Path key={i} d={d} />
          ))}
        </G>
        <Path d={coast} stroke="#4F5261" strokeWidth={1.7} fill="none" />
        <Path d={lanes[0]} stroke="#685464" strokeWidth={1.5} fill="none" />
        <Path
          d="M75-10q40 60 15 88t42 65M310-15q-40 38-25 55t-14 40"
          stroke="#234359"
          strokeWidth={2}
          fill="none"
        />
      </Svg>
      <T
        size={12}
        weight="700"
        style={{
          position: "absolute",
          left: "40%",
          top: "31%",
          color: "#D9E4EF",
        }}
      >
        Сочи
      </T>
      <T
        size={11}
        style={{
          position: "absolute",
          right: "30%",
          top: "68%",
          color: "#8195AA",
        }}
      >
        Чёрное море
      </T>
      {venues.map((v) => {
        const along = Math.max(0, Math.min(1, (v.latitude - 43.58) / 0.06));
        const x = 12 + along * 72;
        const y = 76 - along * 60 + (v.artwork % 2 ? 7 : -6);
        return (
          <Pressable
            key={v.id}
            accessibilityRole="button"
            accessibilityLabel={`На карте: ${v.name}`}
            aria-selected={v.id === selected}
            onPress={() => onSelect(v)}
            style={{
              position: "absolute",
              left: `${x}%`,
              top: `${y}%`,
              marginLeft: -22,
              marginTop: -22,
              width: 44,
              height: 44,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <View
              style={{
                width: 25,
                height: 25,
                transform: [{ rotate: "45deg" }],
                borderRadius: 13,
                borderBottomRightRadius: 2,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: v.id === selected ? c.secondary : c.primary,
                borderWidth: 1,
                borderColor: "#FCC6E0",
              }}
            >
              <View style={{ transform: [{ rotate: "-45deg" }] }}>
                <Icon name="glass" size={14} color="#fff" />
              </View>
            </View>
          </Pressable>
        );
      })}
      <T
        size={10}
        style={{ position: "absolute", bottom: 5, left: 9, color: "#A7B2C2" }}
      >
        Демо-схема
      </T>
      <View
        style={{
          position: "absolute",
          right: 5,
          bottom: 5,
          flexDirection: "row",
          gap: 3,
        }}
      >
        {onExpand && (
          <IconButton
            icon="map"
            onMedia
            label="Карта всех мест"
            onPress={onExpand}
          />
        )}
        {onRecenter && (
          <IconButton
            icon="locate"
            onMedia
            label="Моё местоположение"
            onPress={onRecenter}
          />
        )}
      </View>
    </View>
  );
}
