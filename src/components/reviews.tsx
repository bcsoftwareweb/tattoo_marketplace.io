"use client";

import { useEffect, useState } from "react";
import { useDemo } from "@/context/demo-context";
import { Button, Field, Area, StarIcon, TextInput } from "@/components/ui";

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
