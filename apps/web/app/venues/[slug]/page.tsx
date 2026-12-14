import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { hoursLabel } from "@tusochi/shared";
import { getVenue } from "../../../lib/api";
import { Artwork } from "../../../components/Artwork";
import { BookingRequest } from "../../../components/BookingRequest";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };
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
    : { title: "Не найдено" };
}
export default async function VenuePage({ params }: Props) {
  const v = await getVenue((await params).slug);
  if (!v) notFound();
  return (
    <>
      <Link className="back" href="/">
        ← В афишу
      </Link>
      <div className="detail">
        <div className="stack">
          <Artwork index={5} photo={v.photos?.[0]} />
          <span className="label">{v.kind} · ДЕМО</span>
          <h1>{v.name}</h1>
          <p>{v.description}</p>
          <div className="card">
            <h3>{v.district}</h3>
            <p className="muted">
              {v.address}
              <br />
              Ежедневно {hoursLabel(v.hours[0])} (МСК)
            </p>
          </div>
        </div>
        <BookingRequest venue={v} />
      </div>
    </>
  );
}
