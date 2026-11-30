"use client";

import { useEffect, useState } from "react";
import { useDemo } from "@/context/demo-context";
import type { Artist, Review } from "@/lib/types";
import { SocialLinkList } from "@/components/social-links";
import { Button, Field, Area, frame, Photo, Rating, StarIcon, TextInput } from "@/components/ui";

export function StarPicker({ value, onChange }: { value: number; onChange: (rating: number) => void }) {
  const [hover, setHover] = useState(0);
  const active = hover || value;
  return (
    <div className="flex flex-wrap items-center gap-3" onMouseLeave={() => setHover(0)}>
      <div className="flex" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((mark) => (
          <button
            key={mark}
            type="button"
            role="radio"
            aria-checked={value === mark}
            aria-label={`${mark} star${mark === 1 ? "" : "s"}`}
            onMouseEnter={() => setHover(mark)}
            onFocus={() => setHover(mark)}
            onBlur={() => setHover(0)}
            onClick={() => onChange(mark)}
            className="grid h-11 w-11 place-items-center text-current outline-none focus-visible:ring-2 focus-visible:ring-current"
          >
            <StarIcon filled={mark <= active} className="h-8 w-8" />
          </button>
        ))}
      </div>
      <span className="text-sm text-mute">{value ? `${value} of 5` : "Choose a rating"}</span>
    </div>
  );
}

export function ReviewComposer({ bookingId }: { bookingId: string }) {
  const { state, submitReview } = useDemo();
  const booking = state.bookings.find((item) => item.id === bookingId);
  const existing = state.reviews.find((review) => review.bookingId === bookingId);
  const [rating, setRating] = useState(existing?.rating ?? 0);
  const [title, setTitle] = useState(existing?.title ?? "");
  const [body, setBody] = useState(existing?.body ?? "");

  useEffect(() => {
    if (!existing) return;
    setRating(existing.rating);
    setTitle(existing.title);
    setBody(existing.body);
  }, [existing]);

  if (!booking || booking.status !== "completed") return null;
  if (existing?.status === "removed") {
    return <p className="text-sm text-mute">An administrator removed this review.</p>;
  }

  function save(event: React.FormEvent) {
    event.preventDefault();
    submitReview({ bookingId, rating, title, body });
  }

  return (
    <form className="grid gap-5" onSubmit={save}>
      <div>
        <p className="font-display text-2xl">{existing ? "Update your review" : "Rate this sitting"}</p>
        {existing?.status === "flagged" ? <p className="mt-2 text-sm text-mute">This review is hidden until an administrator publishes it.</p> : null}
        <div className="mt-4">
          <StarPicker value={rating} onChange={setRating} />
        </div>
      </div>
      <Field label="Title">
        <TextInput value={title} onChange={(event) => setTitle(event.target.value)} maxLength={80} required />
      </Field>
      <Field label="Review">
        <Area value={body} onChange={(event) => setBody(event.target.value)} maxLength={600} required />
      </Field>
      <div>
        <Button type="submit" disabled={rating < 1}>{existing ? "Update review" : "Publish review"}</Button>
      </div>
    </form>
  );
}

function ArtistReviewForm({ artistId, existing }: { artistId: string; existing: Review | null }) {
  const { submitReview } = useDemo();
  const [rating, setRating] = useState(existing?.rating ?? 0);
  const [title, setTitle] = useState(existing?.title ?? "");
  const [body, setBody] = useState(existing?.body ?? "");

  useEffect(() => {
    setRating(existing?.rating ?? 0);
    setTitle(existing?.title ?? "");
    setBody(existing?.body ?? "");
  }, [existing]);

  function save(event: React.FormEvent) {
    event.preventDefault();
    submitReview({ artistId, rating, title, body });
  }

  return (
    <form className="grid max-w-xl gap-5" onSubmit={save}>
      <StarPicker value={rating} onChange={setRating} />
      <Field label="Title">
        <TextInput value={title} onChange={(event) => setTitle(event.target.value)} maxLength={80} required />
      </Field>
      <Field label="Review">
        <Area value={body} onChange={(event) => setBody(event.target.value)} maxLength={600} required />
      </Field>
      <div>
        <Button type="submit" disabled={rating < 1}>{existing ? "Update review" : "Publish review"}</Button>
      </div>
    </form>
  );
}

function ArtistReviewIdentity({ artist, styleNames }: { artist: Artist; styleNames: string[] }) {
  return (
    <header className="bg-white">
      <div className={`${frame} artist-intro`}>
        <div className="artist-portrait">
          <Photo src={artist.photo} alt={artist.name} className="block h-full w-full object-cover" />
        </div>
        <div className="artist-copy flex flex-col justify-center">
          <p className="text-xs uppercase tracking-[0.18em] text-mute">{artist.neighborhood}, {artist.borough}</p>
          <h1 className="mt-2 font-express text-[clamp(2.5rem,4.5vw,4.5rem)] leading-[0.9]">{artist.name}</h1>
          <p className="mt-3 text-sm text-mute">{artist.studioName}</p>
          <div className="mt-3"><Rating value={artist.rating} count={artist.reviewCount} /></div>
          <p className="mt-4 max-w-xl text-sm leading-6">{artist.bio}</p>
          <SocialLinkList socials={artist.socials} legacyInstagram={artist.instagram} />
          <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <div><dt className="text-mute">Experience</dt><dd>{artist.yearsExperience} years</dd></div>
            <div><dt className="text-mute">Styles</dt><dd>{styleNames.join(", ")}</dd></div>
            <div><dt className="text-mute">Specialties</dt><dd>{artist.specialties.join(", ")}</dd></div>
          </dl>
        </div>
      </div>
    </header>
  );
}

export function ArtistReviewPage({ slug }: { slug: string }) {
  const { state, session } = useDemo();
  const artist = state.artists.find((item) => item.slug === slug);
  if (!artist) {
    return <div className={`${frame} py-16`}><h1 className="font-display text-4xl">Artist not found</h1></div>;
  }
  const styleNames = artist.styleIds.map((id) => state.styles.find((style) => style.id === id)?.name).filter((name): name is string => Boolean(name));
  const customer = session?.role === "customer" ? session : null;
  const prior = customer
    ? state.reviews.find((review) => review.customerId === customer.userId && review.artistId === artist.id && !review.bookingId) ?? null
    : null;
  const blocked = prior?.status === "removed";

  return (
    <article>
      <ArtistReviewIdentity artist={artist} styleNames={styleNames} />
      <section className={`${frame} py-16`}>
        <h2 className="font-display text-3xl">Review {artist.name}</h2>
        <p className="mt-4 max-w-xl text-sm leading-6 text-mist">Write about a sitting with {artist.name}. This includes work you had done before joining BLACKLINE.</p>
        <div className="mt-8">
          {!customer ? (
            <div className="max-w-xl">
              <p className="text-sm leading-6 text-mist">Reviews are written from a customer account.</p>
              <div className="mt-6"><Button href={`/login?next=${encodeURIComponent(`/artists/${artist.slug}/review`)}`}>Customer sign in</Button></div>
            </div>
          ) : blocked ? (
            <p className="text-sm text-mist">An administrator removed this review.</p>
          ) : (
            <ArtistReviewForm artistId={artist.id} existing={prior} />
          )}
        </div>
        <div className="mt-10">
          <Button href={`/artists/${artist.slug}`} variant="secondary">Back to profile</Button>
        </div>
      </section>
    </article>
  );
}
