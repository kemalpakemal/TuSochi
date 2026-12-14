import type { Metadata } from "next";
import Link from "next/link";
import { themes } from "@tusochi/tokens";
import "./styles.css";
export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  ),
  title: {
    default: "TuSochi — твой город, твой вечер",
    template: "%s · TuSochi",
  },
  description:
    "Демо-каталог мест и событий Сочи. Заявки на столик с ручным подтверждением.",
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  const variables = Object.entries(themes.dark)
    .map(([k, v]) => `--${k}:${v}`)
    .join(";");
  return (
    <html lang="ru">
      <head>
        <style>{`:root{${variables}}`}</style>
      </head>
      <body>
        <header>
          <Link className="brand" href="/">
            Tu<span>Sochi</span>
          </Link>
          <nav>
            <Link href="/">Афиша</Link>
            <Link href="/partner/events">Для заведений</Link>
            <span className="badge">ДЕМО · 18+</span>
          </nav>
        </header>
        <main>{children}</main>
        <footer>
          TuSochi · Тестовая версия 0.1.0 · Все места и события вымышлены{" "}
          <Link href="/admin">Администратор</Link>
        </footer>
      </body>
    </html>
  );
}
