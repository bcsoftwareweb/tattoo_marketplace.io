import { describe, expect, it } from "vitest";
import { submitArtistReview } from "@/lib/mutations";
import { createSeed } from "@/lib/seed";
import type { Actor } from "@/lib/types";

const customer: Actor = { role: "customer", userId: "maya-chen" };
const artist: Actor = { role: "artist", userId: "nova-reyes" };
const now = "2026-11-12T15:00:00Z";

const draft = {
  bookingId: "bk-maya-marco",
  rating: 4,
  title: "Script that fits the arm",
  body: "Marco drew the name for the forearm instead of dropping in a font.",
};

describe("artist reviews", () => {
  it("lets a customer review a completed sitting and updates the public rating", () => {
    const state = createSeed();
    const before = state.artists.find((item) => item.id === "marco-ruiz");
    const result = submitArtistReview(state, draft, customer, now);
    expect(result.error).toBeUndefined();
    const review = result.state.reviews.find((item) => item.id === result.id);
    expect(review).toMatchObject({
      artistId: "marco-ruiz",
      customerId: "maya-chen",
      bookingId: "bk-maya-marco",
      rating: 4,
      status: "published",
    });
    const after = result.state.artists.find((item) => item.id === "marco-ruiz");
    expect(after?.reviewCount).toBe((before?.reviewCount ?? 0) + 1);
    expect(after?.rating).toBeGreaterThan(0);
    expect(result.state.notifications[0]).toMatchObject({ userId: "marco-ruiz", role: "artist" });
  });

  it("rejects a review before the sitting is complete", () => {
    const result = submitArtistReview(
      createSeed(),
      { ...draft, bookingId: "bk-maya-nova", title: "Too early", body: "This appointment is still confirmed, so it should not be reviewable." },
      customer,
      now,
    );
    expect(result.error).toContain("completed");
  });

  it("rejects a visit that belongs to another customer", () => {
    const result = submitArtistReview(createSeed(), { ...draft, bookingId: "bk-lila-nova" }, customer, now);
    expect(result.error).toContain("not on this account");
  });

  it("rejects an artist account", () => {
    const result = submitArtistReview(createSeed(), draft, artist, now);
    expect(result.error).toContain("customer");
  });

  it("updates the existing review for that visit", () => {
    const state = createSeed();
    const before = state.reviews.length;
    const result = submitArtistReview(
      state,
      {
        bookingId: "bk-maya-sage",
        rating: 3,
        title: "Band was measured standing",
        body: "The lines still meet, but the sitting ran longer than the quote suggested.",
      },
      customer,
      now,
    );
    expect(result.error).toBeUndefined();
    expect(result.state.reviews).toHaveLength(before);
    expect(result.state.reviews.find((item) => item.bookingId === "bk-maya-sage")).toMatchObject({ rating: 3, title: "Band was measured standing" });
  });

  it("does not let a removed review be published again", () => {
    const state = createSeed();
    const removed = {
      ...state,
      reviews: state.reviews.map((review) => (review.bookingId === "bk-maya-sage" ? { ...review, status: "removed" as const } : review)),
    };
    const result = submitArtistReview(
      removed,
      {
        bookingId: "bk-maya-sage",
        rating: 5,
        title: "Trying again",
        body: "This should stay removed after an administrator takes it down.",
      },
      customer,
      now,
    );
    expect(result.error).toContain("removed");
  });

  it("rejects a short review", () => {
    const result = submitArtistReview(createSeed(), { ...draft, title: "Ok", body: "Too short." }, customer, now);
    expect(result.error).toBeTruthy();
  });
});
