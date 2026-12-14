"use client";
import { useState } from "react";
import Link from "next/link";
import {
  categories,
  districts,
  visibleEvents,
  dateLabel,
  timeLabel,
  type Catalog as CatalogData,
} from "@tusochi/shared";
import { Artwork } from "./Artwork";
export function Catalog({ data }: { data: CatalogData }) {
  const [q, setQ] = useState(""),
    [category, setCategory] = useState(""),
    [district, setDistrict] = useState("");
  const events = visibleEvents(data.events, data.venues, {
    q,
    category,
    district,
    mode: "all",
  });
  return (
    <>
      <div className="filters">
        <label>
          Найти свой вечер
          <input
            placeholder="Событие, место или артист"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <label>
          Формат
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">Все форматы</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Район
          <select
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
          >
            <option value="">Весь Сочи</option>
            {districts.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="row spread">
        <h2>Ближайшие события</h2>
        <span className="muted">{events.length} в афише</span>
      </div>
      <div className="grid">
        {events.map((event) => (
          <Link
            key={event.id}
            href={`/events/${event.slug}`}
            className="card event-card"
          >
            <Artwork index={event.artwork} photo={event.photos?.[0]} />
            <div className="info">
              <p className="label">
                {categories.find((c) => c.id === event.category)?.label} · 18+
              </p>
              <h3>{event.name.replace("Демо · ", "")}</h3>
              <p className="muted">
                {dateLabel(event.startsAt)} · {timeLabel(event.startsAt)}
                <br />
                {data.venues.find((v) => v.id === event.venueId)?.name}
              </p>
            </div>
          </Link>
        ))}
      </div>
      {!events.length && (
        <div className="card">
          <h3>Пока тихо</h3>
          <p className="muted">Попробуйте другой район или формат.</p>
        </div>
      )}
      <section className="section">
        <h2>Места с характером</h2>
        <div className="grid">
          {data.venues
            .filter((v) => !district || v.district === district)
            .map((v) => (
              <Link key={v.id} className="card" href={`/venues/${v.slug}`}>
                <span className="label">{v.kind}</span>
                <Artwork index={5} photo={v.photos?.[0]} />
                <h3>{v.name}</h3>
                <p className="muted">{v.district} ↗</p>
              </Link>
            ))}
        </div>
      </section>
    </>
  );
}
