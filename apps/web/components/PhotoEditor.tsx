import Image from "next/image";
import { useState } from "react";
import { MAX_PHOTO_LENGTH } from "@tusochi/shared";

// Перекодирование уменьшает файл и убирает метаданные камеры перед отправкой.
async function preparePhoto(file: File) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 12 * 1024 * 1024
  )
    throw Error("Выберите JPG, PNG или WebP размером до 12 МБ.");
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    for (const edge of [1200, 900, 640, 420]) {
      const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw Error("Браузер не смог обработать фотографию.");
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const photo = canvas.toDataURL("image/jpeg", 0.76);
      if (photo.length <= MAX_PHOTO_LENGTH) return photo;
    }
    throw Error("Выберите фотографию меньшего размера.");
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
  const venue = limit === 1;
  return (
    <fieldset className="photo-editor" disabled={busy}>
      <legend>{venue ? "Фото заведения" : "Фотографии мероприятия"}</legend>
      <p className="muted">
        {venue
          ? "Покажите фасад или интерьер площадки."
          : "До четырёх снимков. Первый станет обложкой события."}
      </p>
      <div className="photo-strip">
        {photos.map((p, i) => (
          <div key={i}>
            <Image
              alt={venue ? "Фото заведения" : `Фото мероприятия ${i + 1}`}
              src={p}
              width={160}
              height={100}
              unoptimized
            />
            <button
              type="button"
              className="secondary"
              onClick={() => onChange(photos.filter((_, n) => n !== i))}
            >
              Убрать фото {i + 1}
            </button>
          </div>
        ))}
      </div>
      <label>
        {venue ? "Выбрать фото заведения" : "Выбрать фото мероприятия"}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple={!venue}
          onChange={async (e) => {
            const files = Array.from(e.currentTarget.files ?? []);
            e.currentTarget.value = "";
            if (!files.length) return;
            setError("");
            const initial = venue ? [] : photos;
            if (files.length + initial.length > limit) {
              setError("Превышено допустимое число фотографий.");
              return;
            }
            onBusy(true);
            try {
              const next = [...initial];
              for (const file of files) next.push(await preparePhoto(file));
              onChange(next);
            } catch (err) {
              setError(
                err instanceof Error
                  ? err.message
                  : "Не удалось прочитать изображение.",
              );
            } finally {
              onBusy(false);
            }
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
    </fieldset>
  );
}
