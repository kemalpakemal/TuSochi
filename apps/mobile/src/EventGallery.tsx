import { useState } from "react";
import { View, StyleSheet } from "react-native";
import { Artwork, IconButton, T } from "./ui";
import { media } from "@tusochi/tokens";

export function EventGallery({
  photos,
  artwork,
}: {
  photos: string[];
  artwork: number;
}) {
  const [selected, setSelected] = useState(0);
  const count = photos.length;
  return (
    <View>
      <Artwork index={artwork} photo={photos[selected]} height={258} />
      {count > 1 && (
        <View style={styles.controls}>
          <IconButton
            icon="back"
            label="Предыдущее фото"
            onMedia
            onPress={() => setSelected((selected + count - 1) % count)}
          />
          <View style={styles.counter} accessibilityLiveRegion="polite">
            <T size={12} style={{ color: media.ink }}>
              Фото {selected + 1} из {count}
            </T>
          </View>
          <IconButton
            icon="right"
            label="Следующее фото"
            onMedia
            onPress={() => setSelected((selected + 1) % count)}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  controls: {
    position: "absolute",
    bottom: 8,
    left: 8,
    right: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  counter: {
    backgroundColor: media.background,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
});
