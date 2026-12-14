import Link from "next/link";
export default function NotFound() {
  return (
    <div className="card">
      <h1>Пока пусто</h1>
      <p>Такой страницы нет или публикация недоступна.</p>
      <Link className="button" href="/">
        В афишу
      </Link>
    </div>
  );
}
