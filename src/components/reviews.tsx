"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useDemo } from "@/context/demo-context";
import { cn, formatDate } from "@/lib/format";
import { Button, Empty, Field, PageHeader, Area, TextInput } from "@/components/ui";

export function StarPicker({ value, onChange }: { value: number; onChange: (rating: number) => void }) {
  return (
    <div className="flex gap-2" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((mark) => (
        <button
          key={mark}
          type="button"
          role="radio"
          aria-checked={value === mark}
          aria-label={`${mark} star${mark === 1 ? "" : "s"}`}
          onClick={() => onChange(mark)}
          className={cn("h-8 w-10", mark <= value ? "bg-current" : "bg-detail")}
        />
      ))}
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
    <form className="grid gap-3" onSubmit={save}>
      <p className="text-sm font-medium">{existing ? "Update your review" : "Rate this sitting"}</p>
      {existing?.status === "flagged" ? <p className="text-sm text-mute">This review is hidden until an administrator publishes it.</p> : null}
      <Field label="Stars">
        <StarPicker value={rating} onChange={setRating} />
      </Field>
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

export function CustomerReviews() {
  const { state, session } = useDemo();
  if (!session || session.role !== "customer") return null;
  const visits = state.bookings
    .filter((booking) => booking.customerId === session.userId && booking.status === "completed")
    .sort((a, b) => (a.appointmentDate < b.appointmentDate ? 1 : -1));

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Customer"
        title="Reviews"
        description="Rate an artist after a completed sitting. Each visit can have one review, and you can update it later."
      />
      {visits.length ? (
        <ul className="grid gap-4">
          {visits.map((booking) => {
            const artist = state.artists.find((item) => item.id === booking.artistId);
            return (
              <li key={booking.id} className="grid gap-4 border border-line bg-white p-4">
                <div>
                  {artist ? (
                    <Link href={`/artists/${artist.slug}`} className="font-medium underline">{artist.name}</Link>
                  ) : (
                    <p className="font-medium">Artist</p>
                  )}
                  <p className="mt-1 text-sm text-mute">{booking.serviceName} · {formatDate(booking.appointmentDate)}</p>
                </div>
                <ReviewComposer bookingId={booking.id} />
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty
          title="No completed sittings"
          body="After an artist marks an appointment complete, you can rate them here."
          action={<Button href="/customer/bookings">View bookings</Button>}
        />
      )}
    </div>
  );
}

export function ArtistVisitReviews({ artistId }: { artistId: string }) {
  const { state, session } = useDemo();
  if (session?.role !== "customer") return null;
  const visits = state.bookings
    .filter((booking) => booking.customerId === session.userId && booking.artistId === artistId && booking.status === "completed")
    .sort((a, b) => (a.appointmentDate < b.appointmentDate ? 1 : -1));
  if (!visits.length) return null;

  return (
    <div className="mb-10 border border-line p-4">
      <h3 className="font-display text-2xl">Your visits</h3>
      <p className="mt-2 text-sm leading-6 text-mute">You can rate this artist because a sitting with them is complete.</p>
      <div className="mt-5 grid gap-6">
        {visits.map((booking) => (
          <div key={booking.id}>
            <p className="text-sm text-mute">{booking.serviceName} · {formatDate(booking.appointmentDate)}</p>
            <div className="mt-3">
              <ReviewComposer bookingId={booking.id} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
