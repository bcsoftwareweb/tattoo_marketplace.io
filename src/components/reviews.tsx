"use client";

import { useEffect, useState } from "react";
import { useDemo } from "@/context/demo-context";
import type { Review } from "@/lib/types";
import { Button, Field, Area, frame, StarIcon, TextInput } from "@/components/ui";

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

export function ArtistReviewPage({ slug }: { slug: string }) {
  const { state, session } = useDemo();
  const artist = state.artists.find((item) => item.slug === slug);
  if (!artist) {
    return <div className={`${frame} py-16`}><h1 className="font-display text-4xl">Artist not found</h1></div>;
  }
  if (!session || session.role !== "customer") {
    return (
      <div className={`${frame} max-w-2xl py-16`}>
        <h1 className="font-display text-4xl">Sign in to review {artist.name}</h1>
        <p className="mt-4 text-sm leading-6 text-mute">Reviews are written from a customer account.</p>
        <div className="mt-6"><Button href={`/login?next=${encodeURIComponent(`/artists/${artist.slug}/review`)}`}>Customer sign in</Button></div>
      </div>
    );
  }

  const prior = state.reviews.find((review) => review.customerId === session.userId && review.artistId === artist.id && !review.bookingId) ?? null;
  const blocked = prior?.status === "removed";

  return (
    <div className={`${frame} max-w-3xl py-16`}>
      <p className="text-xs uppercase tracking-[0.18em] text-mute">{artist.neighborhood}</p>
      <h1 className="mt-3 font-display text-4xl">Review {artist.name}</h1>
      <p className="mt-4 max-w-xl text-sm leading-6 text-mute">Write about a sitting with {artist.name}. This includes work you had done before joining BLACKLINE.</p>
      <div className="mt-8">
        {blocked ? (
          <p className="text-sm text-mute">An administrator removed this review.</p>
        ) : (
          <ArtistReviewForm artistId={artist.id} existing={prior} />
        )}
      </div>
      <div className="mt-10">
        <Button href={`/artists/${artist.slug}`} variant="secondary">Back to profile</Button>
      </div>
    </div>
  );
}
