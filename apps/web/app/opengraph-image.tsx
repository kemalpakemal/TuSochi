import { ImageResponse } from "next/og";
import { themes } from "@tusochi/tokens";
export const alt = "TuSochi — твой город, твой вечер";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export default function Image() {
  const c = themes.dark;
  return new ImageResponse(
    <div
      style={{
        background: c.background,
        color: c.text,
        display: "flex",
        width: "100%",
        height: "100%",
        padding: 72,
        flexDirection: "column",
        justifyContent: "space-between",
      }}
    >
      <div style={{ fontSize: 42, display: "flex" }}>
        TuSochi <span style={{ color: c.primary }}>+</span>
      </div>
      <div
        style={{
          fontSize: 76,
          lineHeight: 1.1,
          fontWeight: 800,
          display: "flex",
        }}
      >
        Твой город. Твой вечер.
      </div>
      <div style={{ color: c.muted, fontSize: 24, display: "flex" }}>
        СОЧИ · МЕСТА И СОБЫТИЯ · ДЕМО · 18+
      </div>
    </div>,
    size,
  );
}
