"use client";
export default function Failed({ reset }: { reset: () => void }) {
  return (
    <main>
      <h1>Не удалось загрузить страницу</h1>
      <button onClick={reset}>Повторить</button> <a href="/">Меню</a>
    </main>
  );
}
