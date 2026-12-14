import React, { createContext, useContext, useState } from "react";
import {
  Text,
  View,
  Pressable,
  TextInput,
  StyleSheet,
  Image,
  type TextStyle,
  type ViewStyle,
  type TextInputProps,
} from "react-native";
import Svg, { Path } from "react-native-svg";
import { eventPhoto } from "./photos";
import {
  themes,
  geometry,
  media,
  iconPaths,
  statusTone,
  type IconName,
  type Theme,
} from "@tusochi/tokens";
export const ThemeContext = createContext<Theme>(themes.dark);
export const useTheme = () => useContext(ThemeContext);
export function T({
  children,
  size = 16,
  muted = false,
  weight = "400",
  style,
}: {
  children: React.ReactNode;
  size?: number;
  muted?: boolean;
  weight?: TextStyle["fontWeight"];
  style?: TextStyle;
}) {
  const c = useTheme();
  return (
    <Text
      style={[
        {
          color: muted ? c.muted : c.text,
          fontSize: size,
          lineHeight: size * 1.4,
          fontWeight: weight,
          flexShrink: 1,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
export function Icon({
  name,
  size = 22,
  color,
  filled = false,
}: {
  name: IconName;
  size?: number;
  color?: string;
  filled?: boolean;
}) {
  const c = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
      <Path
        d={iconPaths[name]}
        stroke={color || c.text}
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill={filled ? color || c.primary : "none"}
      />
    </Svg>
  );
}
export function IconButton({
  icon,
  label,
  onPress,
  selected = false,
  onMedia = false,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  selected?: boolean;
  onMedia?: boolean;
}) {
  const c = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 14,
        borderWidth: 2,
        borderColor: focus ? c.focus : "transparent",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: onMedia
          ? media.background
          : pressed
            ? c.raised
            : "transparent",
      })}
    >
      <Icon
        name={icon}
        color={selected ? c.accentText : onMedia ? media.ink : c.text}
        filled={selected && icon === "heart"}
      />
    </Pressable>
  );
}
export function Button({
  label,
  onPress,
  secondary = false,
  variant,
  disabled = false,
  small = false,
  icon,
}: {
  label: string;
  onPress: () => void;
  secondary?: boolean;
  variant?: "primary" | "secondary" | "tertiary";
  disabled?: boolean;
  small?: boolean;
  icon?: IconName;
}) {
  const c = useTheme();
  const [focus, setFocus] = useState(false);
  const type = variant || (secondary ? "tertiary" : "primary");
  const ink = disabled
    ? c.onDisabled
    : type === "primary"
      ? c.onPrimary
      : type === "secondary"
        ? c.onSecondary
        : c.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      style={({ pressed }) => ({
        minHeight:
          type === "tertiary" ? geometry.tertiaryHeight : geometry.buttonHeight,
        paddingHorizontal: small ? 12 : 18,
        paddingVertical: 10,
        borderRadius: geometry.buttonRadius,
        backgroundColor: disabled
          ? c.disabled
          : type === "primary"
            ? pressed
              ? c.primaryPressed
              : c.primary
            : type === "secondary"
              ? pressed
                ? c.secondaryPressed
                : c.secondary
              : pressed
                ? c.raised
                : c.surface,
        borderWidth: focus ? 2 : 1,
        borderColor: focus
          ? c.focus
          : type === "tertiary"
            ? c.borderStrong
            : "transparent",
        flexDirection: "row",
        gap: 8,
        alignItems: "center",
        justifyContent: "center",
        maxWidth: "100%",
      })}
    >
      {icon && <Icon name={icon} color={ink} size={18} />}
      <T
        size={small ? 14 : 16}
        weight="700"
        style={{ color: ink, textAlign: "center" }}
      >
        {label}
      </T>
    </Pressable>
  );
}
export function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active?: boolean;
  onPress: () => void;
}) {
  const c = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!active }}
      onPress={onPress}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      style={{ minHeight: 44, justifyContent: "center", paddingVertical: 4 }}
    >
      <View
        style={{
          minHeight: geometry.chipHeight,
          paddingVertical: 5,
          paddingHorizontal: 12,
          borderRadius: 999,
          borderWidth: 2,
          borderColor: focus ? c.focus : "transparent",
          backgroundColor: active ? c.primary : c.raised,
          justifyContent: "center",
        }}
      >
        <T
          size={13}
          weight="600"
          style={{ color: active ? c.onPrimary : c.muted }}
        >
          {label}
        </T>
      </View>
    </Pressable>
  );
}
export function TimeSegment({
  value,
  onChange,
}: {
  value: string | undefined;
  onChange: (mode: "now" | "tonight") => void;
}) {
  const c = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        gap: 8,
      }}
    >
      {(
        [
          { id: "now", label: "Сейчас" },
          { id: "tonight", label: "Сегодня вечером" },
        ] as const
      ).map((x) => (
        <Pressable
          key={x.id}
          accessibilityRole="button"
          accessibilityLabel={x.label}
          accessibilityState={{ selected: value === x.id }}
          onPress={() => onChange(x.id)}
          style={{
            flex: x.id === "tonight" ? 1.8 : 1,
            minHeight: 44,
            paddingHorizontal: 8,
            paddingVertical: 10,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 24,
            flexDirection: "row",
            gap: 5,
            backgroundColor: value === x.id ? c.primary : c.raised,
          }}
        >
          {x.id === "tonight" && (
            <Icon
              name="moon"
              size={15}
              color={value === x.id ? c.onPrimary : c.muted}
            />
          )}
          <T
            size={14}
            weight="700"
            style={{
              color: value === x.id ? c.onPrimary : c.muted,
              textAlign: "center",
            }}
          >
            {x.label}
          </T>
        </Pressable>
      ))}
    </View>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const c = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ gap: 6, minWidth: 0 }}>
      <T size={13} muted weight="600">
        {label}
      </T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.muted}
        {...props}
        onFocus={(e) => {
          setFocus(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocus(false);
          props.onBlur?.(e);
        }}
        style={[
          {
            minHeight: 52,
            padding: 13,
            color: c.text,
            backgroundColor: c.surface,
            borderColor: focus ? c.focus : c.controlBorder,
            borderWidth: focus ? 2 : 1,
            borderRadius: 14,
            fontSize: 16,
            minWidth: 0,
          },
          props.style,
        ]}
      />
    </View>
  );
}
export function Check({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: () => void;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={onChange}
      style={{
        minHeight: 48,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingVertical: 6,
      }}
    >
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: 7,
          borderWidth: 1,
          borderColor: value ? c.primary : c.controlBorder,
          backgroundColor: value ? c.primary : c.surface,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {value && <Icon name="check" size={18} color={c.onPrimary} />}
      </View>
      <T size={14} style={{ flex: 1 }}>
        {label}
      </T>
    </Pressable>
  );
}
export function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  const c = useTheme();
  return (
    <View
      style={[
        {
          padding: 16,
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.border,
          borderRadius: geometry.cardRadius,
          gap: 12,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
export function StatusBadge({
  status,
  label,
}: {
  status: string;
  label: string;
}) {
  const c = useTheme();
  const tone = statusTone(status);
  const bg = tone === "muted" ? c.raised : c[`${tone}Bg`];
  return (
    <View
      style={{
        alignSelf: "flex-start",
        maxWidth: "100%",
        borderRadius: 10,
        paddingHorizontal: 10,
        paddingVertical: 6,
        backgroundColor: bg,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
      }}
    >
      <Icon
        name={
          tone === "success"
            ? "check"
            : tone === "danger"
              ? "close"
              : tone === "info"
                ? "clock"
                : "info"
        }
        size={16}
        color={c[tone]}
      />
      <T size={13} weight="600" style={{ color: c[tone] }}>
        {label}
      </T>
    </View>
  );
}
export function Empty({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: { label: string; run: () => void };
}) {
  return (
    <Card style={{ paddingVertical: 28, alignItems: "center" }}>
      <Icon name="search" size={28} />
      <T size={20} weight="700" style={{ textAlign: "center" }}>
        {title}
      </T>
      <T muted size={14} style={{ textAlign: "center" }}>
        {body}
      </T>
      {action && <Button label={action.label} onPress={action.run} secondary />}
    </Card>
  );
}
export function Skeleton() {
  const c = useTheme();
  return (
    <View accessibilityLabel="Загрузка каталога" style={{ gap: 16 }}>
      {[0, 1, 2].map((i) => (
        <View
          key={i}
          style={{
            height: 160,
            backgroundColor: c.raised,
            borderRadius: geometry.cardRadius,
            opacity: 1 - i * 0.15,
          }}
        />
      ))}
    </View>
  );
}
export function Artwork({
  photo,
  index = 0,
  height,
}: {
  index?: number;
  photo?: string;
  height?: number;
}) {
  return (
    <Image
      accessible={false}
      source={photo ? { uri: photo } : eventPhoto(index)}
      resizeMode="cover"
      style={{
        width: "100%",
        height,
        aspectRatio: height ? undefined : 16 / 9,
        backgroundColor: media.background,
        borderRadius: geometry.cardRadius,
      }}
    />
  );
}
export const layout = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10, flexShrink: 1 },
  stack: { gap: geometry.sectionGap },
  section: { gap: 14, marginTop: 12 },
});
