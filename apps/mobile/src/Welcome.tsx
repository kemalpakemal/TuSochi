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
        color: large ? "#fff" : c.text,
        fontSize: large ? 66 : 34,
        letterSpacing: large ? -3 : -1.5,
      }}
    >
      Tu<Text style={{ color: "#FF3189" }}>Sochi</Text>
    </Text>
  );
}
export function Welcome({ onAccept }: { onAccept: () => void }) {
  return (
    <ImageBackground
      source={eventPhoto()}
      resizeMode="cover"
      style={{ flex: 1, backgroundColor: "#090911" }}
    >
      <LinearGradient
        colors={[
          "rgba(5,3,14,0.65)",
          "rgba(10,4,19,0.37)",
          "rgba(5,3,12,0.96)",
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
              stroke="#FB147D"
              strokeWidth={8}
              opacity={0.3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <Path
              d="M3 47h28l9-15 9 23 10-44 12 63 9-27h12c-13-15-6-28 4-25 5 1 7 6 8 8 4-9 11-11 16-6 7 7-1 16-15 28l-5-5h55"
              fill="none"
              stroke="#FF71B3"
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
          <Wordmark large />
          <T size={19} style={{ color: "#fff" }}>
            Найди свою вечеринку
          </T>
        </View>
        <View style={{ gap: 14 }}>
          <T size={14} style={{ color: "#F5EDF2", textAlign: "center" }}>
            Каталог для гостей от 18 лет
          </T>
          <Button label="Мне уже есть 18 лет" onPress={onAccept} />
          <T size={12} style={{ color: "#C8C0CC", textAlign: "center" }}>
            Демо-версия · все места и события вымышлены
          </T>
        </View>
      </ScrollView>
    </ImageBackground>
  );
}
