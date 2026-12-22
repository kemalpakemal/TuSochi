import { useMemo } from "react";
import { View } from "react-native";
import Svg, { Rect } from "react-native-svg";
import QRCode from "qrcode";

export function QrMatrix({
  value,
  size = 180,
}: {
  value: string;
  size?: number;
}) {
  const matrix = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: "M" });
    const count = qr.modules.size;
    const cells: { x: number; y: number }[] = [];
    for (let y = 0; y < count; y += 1) {
      for (let x = 0; x < count; x += 1) {
        if (qr.modules.get(y, x)) {
          cells.push({ x, y });
        }
      }
    }
    return { count, cells };
  }, [value]);

  const quiet = 2;
  const viewSize = matrix.count + quiet * 2;

  return (
    <View
      style={{
        backgroundColor: "#FFFFFF",
        padding: 12,
        borderRadius: 14,
        alignSelf: "center",
      }}
    >
      <Svg
        width={size}
        height={size}
        viewBox={`0 0 ${viewSize} ${viewSize}`}
        accessibilityLabel={`QR-код ${value}`}
      >
        <Rect x={0} y={0} width={viewSize} height={viewSize} fill="#FFFFFF" />
        {matrix.cells.map((cell) => (
          <Rect
            key={`${cell.x}-${cell.y}`}
            x={cell.x + quiet}
            y={cell.y + quiet}
            width={1}
            height={1}
            fill="#07090F"
          />
        ))}
      </Svg>
    </View>
  );
}
