import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getEvent } from "../../../lib/api.ts";
import { formatRuDate, formatRuTime } from "../../../lib/sochi-time.ts";
import { Artwork } from "../../../components/Artwork.tsx";
import { VenueActions } from "../../../components/VenueActions.tsx";
import { BookingRequest } from "../../../components/BookingRequest.tsx";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await getEvent((await params).slug);
  return data
    ? {
        title: data.event.name,
        description: data.event.description,
        openGraph: {
          title: data.event.name,
          description: data.event.description,
          images: ["/opengraph-image"],
          type: "website",
        },
      }
    : { title: "Событие не найдено" };
}

export default async function EventPage({ params }: Props) {
  const data = await getEvent((await params).slug);
  if (!data) notFound();
  const { event, venue } = data;

  return (
    <>
      <Link className="back" href="/">
        ← Назад к афише
      </Link>

      <div className="detail">
        <div className="stack">
          <Artwork
            index={0}
            photo={event.coverPhoto}
            alt={event.name}
            className="detail-gallery"
          />

          <div className="meta-line tabular">
            <span className="meta-accent">{event.categoryLabel}</span>
            <span>·</span>
            <span>{formatRuDate(event.startsAt)}</span>
            <span>·</span>
            <span>
              {formatRuTime(event.startsAt)} — {formatRuTime(event.endsAt)} (МСК)
            </span>
            <span>·</span>
            <span>{event.ageLabel}</span>
          </div>

          <h1>{event.name}</h1>
          <p>{event.description}</p>

          {event.specialOffers && (
            <div className="notice">
              <strong>Бонус события:</strong> {event.specialOffers}
            </div>
          )}

          <div className="card stack">
            <h3>Детали программы</h3>
            <div className="meta-line">
              {event.artist && (
                <>
                  <strong>Артист / лайн-ап:</strong>
                  <span>{event.artist}</span>
                  <span>·</span>
                </>
              )}
              <span>{event.entryInfo}</span>
              {event.priceRub > 0 && (
                <>
                  <span>·</span>
                  <span className="tabular">{event.priceRub} ₽</span>
                </>
              )}
            </div>

            <h3>Площадка</h3>
            <p className="muted">
              {venue.name} · {venue.district} · {venue.address}
            </p>
            <div>
              <Link className="button secondary" href={`/venues/${venue.slug}`}>
                Открыть страницу заведения ↗
              </Link>
            </div>
          </div>

          {event.media.length > 0 && (
            <div className="grid-2">
              {event.media.map((m, idx) => (
                <Artwork
                  key={m.id}
                  index={idx}
                  photo={m.url}
                  alt={m.caption || event.name}
                />
              ))}
            </div>
          )}
        </div>

        <div className="stack">
          <VenueActions
            venueId={venue.id}
            venueSlug={venue.slug}
            venueName={venue.name}
            venueAddress={venue.address}
            phone={venue.phone}
            latitude={venue.latitude}
            longitude={venue.longitude}
            eventId={event.id}
            eventName={event.name}
            isEventExpired={event.isExpired}
          />
          <BookingRequest venue={venue} event={event} />
        </div>
      </div>
    </>
  );
}
