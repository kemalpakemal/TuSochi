import { getCatalog } from "../lib/api";
import { Catalog } from "../components/Catalog";
import { Artwork } from "../components/Artwork";
export const dynamic = "force-dynamic";
export default async function Home() {
  let catalog;
  try {
    catalog = await getCatalog();
  } catch {
    return (
      <div className="card">
        <h1>TuSochi</h1>
        <h2>Каталог пока недоступен</h2>
        <p>
          Запустите сервер командой <code>pnpm --filter api dev</code> и
          обновите страницу.
        </p>
        <a className="button" href="/">
          Повторить
        </a>
      </div>
    );
  }
  return (
    <>
      <section className="hero">
        <div>
          <h1>
            Найди свою
            <br />
            <span className="accent">вечеринку</span>
          </h1>
          <p>Афиша Сочи и заявки на столик в заведениях города.</p>
          <span className="badge">Бесплатный демо-каталог · 18+</span>
        </div>
        <Artwork />
      </section>
      <Catalog data={catalog} />
    </>
  );
}
