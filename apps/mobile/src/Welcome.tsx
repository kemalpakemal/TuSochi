import {
  ImageBackground,
  StyleSheet,
  Text,
  View,
  ScrollView,
} from "react-native";
import Svg, { Path } from "react-native-svg";
import { LinearGradient } from "expo-linear-gradient";
import { Button, T, useTheme } from "./ui";
import { eventPhoto } from "./photos";

export function Wordmark({ large = false }: { large?: boolean }) {
  const c = useTheme();
  return (
    <Text
      accessibilityLabel="TuSochi"
      style={{
        fontWeight: "800",
        color: large ? "#FFFFFF" : c.text,
        fontSize: large ? 58 : 30,
        letterSpacing: large ? -2.5 : -1.2,
      }}
    >
      Tu<Text style={{ color: "#FF2E7E" }}>Sochi</Text>
    </Text>
  );
}

export function Welcome({ onAccept }: { onAccept: () => void }) {
  return (
    <ImageBackground
      source={eventPhoto()}
      resizeMode="cover"
      style={{ flex: 1, backgroundColor: "#07090F" }}
    >
      <LinearGradient
        colors={[
          "rgba(7,9,15,0.62)",
          "rgba(7,9,15,0.42)",
          "rgba(7,9,15,0.97)",
        ]}
        style={StyleSheet.absoluteFill}
      />
      <ScrollView
        bounces={false}
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: 26,
          paddingVertical: 32,
        }}
      >
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            alignItems: "center",
            paddingVertical: 36,
          }}
        >
          <Svg accessible={false} width={148} height={82} viewBox="0 0 160 85">
            <Path
              d="M3 47h28l9-15 9 23 10-44 12 63 9-27h12c-13-15-6-28 4-25 5 1 7 6 8 8 4-9 11-11 16-6 7 7-1 16-15 28l-5-5h55"
              fill="none"
              stroke="#FF2E7E"
              strokeWidth={8}
              opacity={0.3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <Path
              d="M3 47h28l9-15 9 23 10-44 12 63 9-27h12c-13-15-6-28 4-25 5 1 7 6 8 8 4-9 11-11 16-6 7 7-1 16-15 28l-5-5h55"
              fill="none"
              stroke="#FF6AA3"
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
          <Wordmark large />
          <T size={18} style={{ color: "#F8FAFC" }}>
            Ночная афиша и карта Сочи
          </T>
        </View>
        <View style={{ gap: 14 }}>
          <T size={14} style={{ color: "#E2E8F0", textAlign: "center" }}>
            Платформа предназначена для гостей от 18 лет
          </T>
          <Button label="Мне уже есть 18 лет" onPress={onAccept} />
          <T size={12} style={{ color: "#94A3B8", textAlign: "center" }}>
            Карта и афиша работают без обязательной регистрации
          </T>
        </View>
      </ScrollView>
    </ImageBackground>
  );
}
