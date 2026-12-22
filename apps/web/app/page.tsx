import Link from "next/link";
import { getCatalog } from "../lib/api.ts";
import { Catalog } from "../components/Catalog.tsx";
import { PWAInstallButton } from "../components/PWAInstall.tsx";

export const dynamic = "force-dynamic";

export default async function Home() {
  let catalog;
  try {
    catalog = await getCatalog();
  } catch {
    return (
      <div className="card stack">
        <h1>TuSochi</h1>
        <h2>Каталог временно недоступен</h2>
        <p className="muted">
          Не удалось подключиться к базе данных. Обновите страницу через
          несколько секунд.
        </p>
        <div className="row">
          <Link className="button" href="/">
            Повторить
          </Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <span className="hero-kicker">
            Сочи · iOS, Android и веб · 18+
          </span>
          <h1>
            Куда пойти <span className="accent">сегодня вечером</span>
          </h1>
          <p className="hero-lead">
            Открытые прямо сейчас бары, клубы и концерты Сочи на карте,
            маршрут в Яндекс Навигаторе, персональные QR-проходки «Я иду» и
            бронирование столиков.
          </p>
          <div className="row">
            <a href="#catalog" className="button">
              Смотреть афишу
            </a>
            <a href="#map" className="button secondary">
              Открыть карту
            </a>
            <PWAInstallButton />
          </div>
          <div className="meta-line tabular">
            <span>{catalog.venues.length} площадок в Сочи</span>
            <span>·</span>
            <span>{catalog.events.length} активных событий</span>
            <span>·</span>
            <span>Просмотр без регистрации</span>
          </div>
        </div>

        <div className="hero-media">
          <img
            src="/images/sochi-hero.jpg"
            alt="Ночной Сочи — набережная и заведения"
            referrerPolicy="no-referrer"
          />
          <div className="hero-scrim">
            <span className="hero-caption">
              Чёрное море · Центральный, Хостинский и Адлерский районы
            </span>
          </div>
        </div>
      </section>

      <Catalog data={catalog} />
    </>
  );
}
