import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Manrope, Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import { AppProviders } from "../components/AuthProvider.tsx";
import { HeaderBar } from "../components/HeaderBar.tsx";
import { MobileBottomNav } from "../components/MobileBottomNav.tsx";
import { OfflineIndicator } from "../components/PWAInstall.tsx";
import "./styles.css";

const displayFont = Manrope({
  subsets: ["latin", "cyrillic"],
  weight: ["600", "700", "800"],
  variable: "--font-display",
});

const bodyFont = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
});

const monoFont = JetBrains_Mono({
  subsets: ["latin", "cyrillic"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
});

export const viewport: Viewport = {
  themeColor: "#07090F",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  ),
  title: {
    default: "TuSochi — афиша, карта заведений и вечера в Сочи",
    template: "%s · TuSochi",
  },
  description:
    "Мобильная геолокационная платформа TuSochi: работающие сейчас бары, клубы и концерты Сочи, маршруты в Яндекс Картах, QR-проходки и бронирование столиков.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "TuSochi",
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/pwa-192x192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="ru"
      data-theme="dark"
      className={`${displayFont.variable} ${bodyFont.variable} ${monoFont.variable}`}
    >
      <body>
        <AppProviders>
          <HeaderBar />
          <OfflineIndicator />
          <main className="page-shell">{children}</main>
          <footer className="site-footer">
            <div className="footer-inner">
              <span>TuSochi · Сочи · Афиша, карта и посещения · 18+</span>
              <div className="row">
                <Link href="/partner">Для заведений</Link>
                <Link href="/profile">Личный кабинет</Link>
                <Link href="/admin">Администратор</Link>
              </div>
            </div>
          </footer>
          <MobileBottomNav />
        </AppProviders>
      </body>
    </html>
  );
}
