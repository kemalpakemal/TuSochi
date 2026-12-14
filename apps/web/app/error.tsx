"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="card">
      <h2>Не удалось загрузить страницу</h2>
      <p>Проверьте, запущен ли сервер TuSochi.</p>
      <button onClick={reset}>Повторить</button>
    </div>
  );
}
