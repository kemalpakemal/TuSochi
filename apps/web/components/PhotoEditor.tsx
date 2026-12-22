"use client";

import { useState } from "react";

const MAX_DATA_URL_LENGTH = 200_000;

async function preparePhoto(file: File): Promise<string> {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 12 * 1024 * 1024
  ) {
    throw new Error("Выберите JPG, PNG или WebP размером до 12 МБ.");
  }
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    for (const edge of [1200, 900, 640, 420]) {
      const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Браузер не смог обработать изображение.");
      ctx.fillStyle = "#07090F";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const photo = canvas.toDataURL("image/jpeg", 0.78);
      if (photo.length <= MAX_DATA_URL_LENGTH) return photo;
    }
    throw new Error("Выберите изображение меньшего размера.");
  } finally {
    bitmap.close();
  }
}

export function PhotoEditor({
  photos,
  limit,
  onChange,
  busy,
  onBusy,
}: {
  photos: string[];
  limit: number;
  onChange: (photos: string[]) => void;
  busy: boolean;
  onBusy: (busy: boolean) => void;
}) {
  const [error, setError] = useState("");
  const single = limit === 1;

  return (
    <div className="stack">
      <div className="row">
        {photos.map((p, i) => (
          <div key={i} className="stack" style={{ width: 150 }}>
            <img
              src={p}
              alt={`Превью ${i + 1}`}
              referrerPolicy="no-referrer"
              style={{
                width: 150,
                height: 94,
                objectFit: "cover",
                borderRadius: 10,
                border: "1px solid var(--border)",
              }}
            />
            <button
              type="button"
              className="button secondary button-compact"
              disabled={busy}
              onClick={() => onChange(photos.filter((_, idx) => idx !== i))}
            >
              Убрать
            </button>
          </div>
        ))}
      </div>

      <label>
        {single ? "Загрузить обложку (JPG, PNG, WebP)" : "Добавить фото"}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple={!single}
          disabled={busy}
          onChange={async (e) => {
            const files = Array.from(e.currentTarget.files ?? []);
            e.currentTarget.value = "";
            if (!files.length) return;
            setError("");
            const base = single ? [] : photos;
            if (files.length + base.length > limit) {
              setError(`Можно загрузить не более ${limit} изображений.`);
              return;
            }
            onBusy(true);
            try {
              const next = [...base];
              for (const f of files) next.push(await preparePhoto(f));
              onChange(next);
            } catch (err) {
              setError(
                err instanceof Error
                  ? err.message
                  : "Не удалось обработать изображение.",
              );
            } finally {
              onBusy(false);
            }
          }}
        />
      </label>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  );
}
