import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getVenue } from "../../../lib/api.ts";
import {
  formatMinutesLabel,
  formatRuDate,
  formatRuTime,
} from "../../../lib/sochi-time.ts";
import { Artwork } from "../../../components/Artwork.tsx";
import { VenueActions } from "../../../components/VenueActions.tsx";
import { BookingRequest } from "../../../components/BookingRequest.tsx";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

const DAY_NAMES = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const v = await getVenue((await params).slug);
  return v
    ? {
        title: v.name,
        description: v.description,
        openGraph: {
          title: v.name,
          description: v.description,
          images: ["/opengraph-image"],
          type: "website",
        },
      }
    : { title: "Заведение не найдено" };
}

export default async function VenuePage({ params }: Props) {
  const v = await getVenue((await params).slug);
  if (!v) notFound();

  return (
    <>
      <Link className="back" href="/">
        ← Назад к афише и карте
      </Link>

      <div className="detail">
        <div className="stack">
          <Artwork
            index={1}
            photo={v.coverPhoto}
            alt={v.name}
            className="detail-gallery"
          />

          <div className="meta-line">
            <span className="meta-accent">{v.kind}</span>
            <span>·</span>
            <span>{v.district}</span>
            <span>·</span>
            <span
              className={
                v.openNow ? "status-text status-open" : "status-text status-warn"
              }
            >
              {v.openNow ? "Открыто сейчас" : "Закрыто сейчас"}
            </span>
            <span>·</span>
            <span>{v.ageLimit}</span>
          </div>

          <h1>{v.name}</h1>
          <p>{v.description}</p>

          {v.specialOffers && (
            <div className="notice">
              <strong>Спецпредложение:</strong> {v.specialOffers}
            </div>
          )}

          <div className="card stack">
            <h3>Адрес и режим работы (МСК)</h3>
            <p className="muted">
              {v.address} · {v.entryInfo}
            </p>
            <div className="grid-2 tabular">
              {v.hours.map((h) => (
                <div key={h.dayOfWeek} className="row spread">
                  <span className="muted">{DAY_NAMES[h.dayOfWeek]}</span>
                  <span>
                    {h.isClosed
                      ? "Выходной"
                      : `${formatMinutesLabel(h.openMinutes)}–${formatMinutesLabel(h.closeMinutes)}`}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {v.media.length > 0 && (
            <section className="stack">
              <h3>Атмосфера площадки</h3>
              <div className="grid-2">
                {v.media.map((m, idx) => (
                  <Artwork
                    key={m.id}
                    index={idx}
                    photo={m.url}
                    alt={m.caption || v.name}
                  />
                ))}
              </div>
            </section>
          )}

          {v.events.length > 0 && (
            <section className="stack">
              <h3>Предстоящие события</h3>
              <div className="grid-2">
                {v.events.map((ev, idx) => (
                  <Link
                    key={ev.id}
                    href={`/events/${ev.slug}`}
                    className="card-interactive"
                  >
                    <Artwork
                      index={idx}
                      photo={ev.coverPhoto}
                      alt={ev.name}
                    />
                    <div className="card-body">
                      <span className="meta-accent">{ev.categoryLabel}</span>
                      <h3>{ev.name}</h3>
                      <div className="meta-line tabular">
                        <span>{formatRuDate(ev.startsAt)}</span>
                        <span>·</span>
                        <span>
                          {formatRuTime(ev.startsAt)}–{formatRuTime(ev.endsAt)}
                        </span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>

        <div className="stack">
          <VenueActions
            venueId={v.id}
            venueSlug={v.slug}
            venueName={v.name}
            venueAddress={v.address}
            phone={v.phone}
            latitude={v.latitude}
            longitude={v.longitude}
          />
          <BookingRequest venue={v} />
        </div>
      </div>
    </>
  );
}
