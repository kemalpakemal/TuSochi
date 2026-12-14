import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { dateLabel, timeLabel } from "@tusochi/shared";
import { getEvent, getCatalog } from "../../../lib/api";
import { Artwork } from "../../../components/Artwork";
import { BookingRequest } from "../../../components/BookingRequest";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const e = await getEvent((await params).slug);
  return e
    ? {
        title: e.name,
        description: e.description,
        openGraph: {
          title: e.name,
          description: e.description,
          images: ["/opengraph-image"],
          type: "website",
        },
      }
    : { title: "Не найдено" };
}
export default async function EventPage({ params }: Props) {
  const event = await getEvent((await params).slug);
  if (!event) notFound();
  const venue = (await getCatalog()).venues.find((v) => v.id === event.venueId);
  if (!venue) notFound();
  return (
    <>
      <Link className="back" href="/">
        ← В афишу
      </Link>
      <div className="detail">
        <div className="stack">
          <Artwork index={event.artwork} photo={event.photos?.[0]} />
          {event.photos?.slice(1).map((photo, i) => (
            <Artwork key={i} photo={photo} />
          ))}
          <span className="label">
            {dateLabel(event.startsAt)} · {timeLabel(event.startsAt)} (МСК) ·
            18+
          </span>
          <h1>{event.name}</h1>
          <p>{event.description}</p>
          <div className="card">
            <h3>{event.artist}</h3>
            <p className="muted">
              До {timeLabel(event.endsAt)} {dateLabel(event.endsAt)}
              <br />
              {event.entryInfo}
            </p>
            <Artwork index={5} photo={venue.photos?.[0]} />
            <h3>О заведении</h3>
            <p>{venue.description}</p>
            <Link className="button secondary" href={`/venues/${venue.slug}`}>
              {venue.name} · {venue.kind} ↗
            </Link>
          </div>
        </div>
        <BookingRequest venue={venue} event={event} />
      </div>
    </>
  );
}
