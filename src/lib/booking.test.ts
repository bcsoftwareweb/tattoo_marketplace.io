import { describe, expect, it } from "vitest";
import { transitionBooking } from "@/lib/booking";
import { balanceSplit, depositSplit } from "@/lib/money";
import { createSeed } from "@/lib/seed";
import { addPostComment, applyBookingAction, createBookingRequest, createSocialPost, respondToHireRequest, sendDepositLink, sendHireRequest, slotsFor, togglePostLike, updateArtistShops } from "@/lib/mutations";
import { filterArtists } from "@/lib/filters";
import type { Actor, Booking, PlatformSettings } from "@/lib/types";

const settings: PlatformSettings = {
  commissionPercent: 12,
  bookingPolicy: "Hold the appointment time after the simulated deposit.",
  cancellationPolicy: "Customers can cancel before the sitting.",
  platformName: "BLACKLINE",
  supportEmail: "hello@blackline.demo",
  tagline: "Index",
  city: "New York",
};

const artist: Actor = { role: "artist", userId: "nova-reyes" };
const customer: Actor = { role: "customer", userId: "maya-chen" };
const admin: Actor = { role: "admin", userId: "avery-quinn" };
const now = "2026-11-10T18:00:00Z";

function pending(overrides: Partial<Booking> = {}): Booking {
  return {
    id: "bk-test",
    customerId: "maya-chen",
    artistId: "nova-reyes",
    serviceId: "svc-nova-reyes-small",
    serviceName: "Small piece",
    durationMinutes: 90,
    idea: "A four-inch olive branch on the inner forearm.",
    placement: "Forearm",
    size: "Small (2–4 in)",
    references: [],
    requestedDate: "2026-11-20",
    requestedTime: "14:00",
    appointmentDate: "2026-11-20",
    appointmentTime: "14:00",
    proposedDate: null,
    proposedTime: null,
    quote: null,
    deposit: null,
    customerBudget: 400,
    artistNote: "",
    status: "pending",
    history: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe("booking transitions", () => {
  it("accepts an unchanged quote into the deposit step", () => {
    const result = transitionBooking(pending(), { type: "accept", quote: 400, deposit: 120, note: "" }, artist, settings, [], now);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.booking.status).toBe("awaiting_deposit");
  });

  it("asks the customer to confirm a revised quote", () => {
    const result = transitionBooking(pending(), { type: "accept", quote: 520, deposit: 160, note: "Needs more time." }, artist, settings, [], now);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.booking.status).toBe("awaiting_customer_confirmation");
  });

  it("rejects a deposit larger than the quote", () => {
    const result = transitionBooking(pending(), { type: "accept", quote: 200, deposit: 240, note: "" }, artist, settings, [], now);
    expect(result.ok).toBe(false);
  });

  it("walks propose, accept, pay, complete, and blocks the wrong role", () => {
    const proposed = transitionBooking(
      pending(),
      { type: "propose", quote: 480, deposit: 144, date: "2026-11-25", time: "14:00", note: "The 20th is full." },
      artist,
      settings,
      [],
      now,
    );
    expect(proposed.ok).toBe(true);
    if (!proposed.ok) return;
    expect(proposed.booking.status).toBe("artist_proposed_changes");

    const wrong = transitionBooking(proposed.booking, { type: "customer_accept" }, artist, settings, [], now);
    expect(wrong.ok).toBe(false);

    const accepted = transitionBooking(proposed.booking, { type: "customer_accept" }, customer, settings, [], now);
    expect(accepted.ok).toBe(true);
    if (!accepted.ok) return;
    expect(accepted.booking.status).toBe("awaiting_deposit");
    expect(accepted.booking.appointmentDate).toBe("2026-11-25");

    const paid = transitionBooking(accepted.booking, { type: "pay_deposit" }, customer, settings, [], now);
    expect(paid.ok).toBe(true);
    if (!paid.ok) return;
    expect(paid.booking.status).toBe("confirmed");
    expect(paid.transactions[0]?.type).toBe("deposit");
    const done = transitionBooking(paid.booking, { type: "complete" }, artist, settings, paid.transactions.map((item, index) => ({ ...item, id: `tx-${index}` })), now);
    expect(done.ok).toBe(true);
    if (!done.ok) return;
    expect(done.booking.status).toBe("completed");
    expect(done.transactions[0]?.type).toBe("balance");
  });

  it("reserves only the paid appointment time and releases it on cancellation", () => {
    const state = createSeed();
    const artistId = "nova-reyes";
    const date = state.artists.find((item) => item.id === artistId)?.availability.find(
      (day) => slotsFor(state, artistId, day.date).length > 1,
    )?.date;
    if (!date) throw new Error("Expected an artist date with multiple available times.");
    const [time, ...otherTimes] = slotsFor(state, artistId, date);
    if (!time || !otherTimes.length) throw new Error("Expected multiple appointment times.");
    const booking = pending({
      id: "bk-slot-payment",
      status: "awaiting_deposit",
      appointmentDate: date,
      requestedDate: date,
      appointmentTime: time,
      requestedTime: time,
      quote: 400,
      deposit: 120,
    });
    const waitingState = { ...state, bookings: [booking, ...state.bookings] };
    const paid = applyBookingAction(waitingState, booking.id, { type: "pay_deposit" }, customer, now);
    expect(paid.error).toBeUndefined();
    expect(slotsFor(paid.state, artistId, date, booking.durationMinutes)).not.toContain(time);
    expect(slotsFor(paid.state, artistId, date, booking.durationMinutes)).toContain(otherTimes[0]);

    const competing = pending({
      ...booking,
      id: "bk-competing-slot",
    });
    const conflict = applyBookingAction(
      { ...paid.state, bookings: [...paid.state.bookings, competing] },
      competing.id,
      { type: "pay_deposit" },
      customer,
      now,
    );
    expect(conflict.error).toContain("appointment time is no longer available");

    const cancelled = applyBookingAction(paid.state, booking.id, { type: "cancel", note: "Reschedule." }, customer, now);
    expect(cancelled.error).toBeUndefined();
    expect(slotsFor(cancelled.state, artistId, date, booking.durationMinutes)).toContain(time);
  });

  it("lets either person move an active appointment, and keeps the sitting in the same status", () => {
    const state = createSeed();
    const booking = state.bookings.find((item) => item.id === "bk-maya-nova");
    const tess = state.bookings.find((item) => item.artistId === "tess-callahan" && item.status === "confirmed");
    if (!booking || !tess) throw new Error("Expected confirmed appointments for Nova and Tess.");
    const nextTime = slotsFor(state, booking.artistId, booking.appointmentDate, booking.durationMinutes, booking.id)
      .find((slot) => slot !== booking.appointmentTime);
    const tessTime = slotsFor(state, tess.artistId, tess.appointmentDate, tess.durationMinutes, tess.id)
      .find((slot) => slot !== tess.appointmentTime);
    if (!nextTime || !tessTime) throw new Error("Expected another open time.");

    const moved = applyBookingAction(
      state,
      booking.id,
      { type: "reschedule", date: booking.appointmentDate, time: nextTime, note: "" },
      artist,
      now,
    );
    expect(moved.error).toBeUndefined();
    expect(moved.state.bookings.find((item) => item.id === booking.id)).toMatchObject({
      status: "confirmed",
      appointmentTime: nextTime,
      proposedDate: null,
    });
    expect(slotsFor(moved.state, booking.artistId, booking.appointmentDate, booking.durationMinutes)).not.toContain(nextTime);
    expect(slotsFor(moved.state, booking.artistId, booking.appointmentDate, booking.durationMinutes)).toContain(booking.appointmentTime);
    expect(moved.state.notifications.some((item) => item.userId === booking.customerId && item.title === "Appointment moved")).toBe(true);

    const restored = applyBookingAction(
      moved.state,
      booking.id,
      { type: "reschedule", date: booking.appointmentDate, time: booking.appointmentTime, note: "Back to the first hour." },
      customer,
      now,
    );
    expect(restored.error).toBeUndefined();
    expect(restored.state.bookings.find((item) => item.id === booking.id)?.appointmentTime).toBe(booking.appointmentTime);
    expect(restored.state.notifications.some((item) => item.userId === booking.artistId && item.title === "Appointment moved")).toBe(true);

    const otherArtist = applyBookingAction(
      state,
      tess.id,
      { type: "reschedule", date: tess.appointmentDate, time: tessTime, note: "Shop day moved." },
      { role: "artist", userId: tess.artistId },
      now,
    );
    expect(otherArtist.error).toBeUndefined();
    expect(otherArtist.state.bookings.find((item) => item.id === tess.id)?.appointmentTime).toBe(tessTime);

    const stranger = applyBookingAction(
      state,
      booking.id,
      { type: "reschedule", date: booking.appointmentDate, time: nextTime, note: "" },
      { role: "artist", userId: tess.artistId },
      now,
    );
    expect(stranger.error).toMatch(/booked artist/);

    const blocked = applyBookingAction(
      { ...state, bookings: [...state.bookings, { ...booking, id: "bk-blocker", appointmentTime: nextTime }] },
      booking.id,
      { type: "reschedule", date: booking.appointmentDate, time: nextTime, note: "" },
      artist,
      now,
    );
    expect(blocked.error).toBe("That time is not open.");

    const finished = transitionBooking(
      pending({ status: "completed", quote: 400, deposit: 120 }),
      { type: "reschedule", date: "2026-11-21", time: "11:00", note: "" },
      artist,
      settings,
      [],
      now,
    );
    expect(finished.ok).toBe(false);
  });

  it("refunds only after money exists", () => {
    const confirmed = pending({ status: "confirmed", quote: 400, deposit: 120, history: [] });
    const early = transitionBooking(confirmed, { type: "refund", note: "Too soon." }, admin, settings, [], now);
    expect(early.ok).toBe(false);
    const deposit = depositSplit(400, 120, 12);
    const refunded = transitionBooking(
      confirmed,
      { type: "refund", note: "Demo refund." },
      admin,
      settings,
      [{ id: "tx", bookingId: "bk-test", customerId: "maya-chen", artistId: "nova-reyes", type: "deposit", amount: deposit.amount, commission: deposit.commission, artistNet: deposit.artistNet, createdAt: now, note: "deposit" }],
      now,
    );
    expect(refunded.ok).toBe(true);
    if (refunded.ok) {
      expect(refunded.booking.status).toBe("refunded");
      expect(refunded.transactions[0]?.amount).toBe(-deposit.amount);
    }
  });
});

describe("money", () => {
  it("splits commission so deposit and balance add up", () => {
    const deposit = depositSplit(420, 126, 12);
    const balance = balanceSplit(420, 126, 12);
    expect(deposit.commission + balance.commission).toBe(Math.round((420 * 12) / 100));
    expect(deposit.artistNet + balance.artistNet).toBe(420 - Math.round((420 * 12) / 100));
  });
});

describe("marketplace data", () => {
  it("sends a payable deposit link into the artist and customer conversation", () => {
    const state = createSeed();
    const booking = state.bookings.find((item) => item.status === "awaiting_deposit");
    const conversation = state.conversations.find((item) =>
      item.artistId === booking?.artistId && item.customerId === booking?.customerId,
    );
    if (!booking || !conversation) throw new Error("Expected a demo deposit booking and conversation.");
    const result = sendDepositLink(
      state,
      conversation.id,
      booking.id,
      { role: "artist", userId: booking.artistId },
      "2026-11-24T18:00:00Z",
    );
    expect(result.error).toBeUndefined();
    expect(result.state.conversations.find((item) => item.id === conversation.id)?.messages.at(-1)).toMatchObject({
      senderRole: "artist",
      depositBookingId: booking.id,
    });
  });

  it("restricts hiring to approved platform artists and adds accepted shop associations", () => {
    const state = createSeed();
    const sent = sendHireRequest(state, {
      artistId: "nova-reyes",
      roleTitle: "Resident artist",
      message: "Join our Williamsburg team.",
      startDate: "2026-12-01",
    }, { role: "shop", userId: "atelier-north" }, "2026-11-24T18:00:00Z");
    expect(sent.error).toBeUndefined();
    expect(sent.state.hireRequests[0]).toMatchObject({
      shopId: "atelier-north",
      artistId: "nova-reyes",
      status: "pending",
    });

    const accepted = respondToHireRequest(
      sent.state,
      sent.state.hireRequests[0].id,
      "accepted",
      { role: "artist", userId: "nova-reyes" },
      "2026-11-24T19:00:00Z",
    );
    expect(accepted.error).toBeUndefined();
    expect(accepted.state.hireRequests[0].status).toBe("accepted");
    expect(accepted.state.artists.find((artist) => artist.id === "nova-reyes")?.shopIds).toContain("atelier-north");
  });

  it("lets an artist control shop associations", () => {
    const state = createSeed();
    const result = updateArtistShops(
      state,
      "nova-reyes",
      ["atelier-north", "30th-avenue-studio", "missing-shop"],
      { role: "artist", userId: "nova-reyes" },
    );
    expect(result.error).toBeUndefined();
    expect(result.state.artists.find((artist) => artist.id === "nova-reyes")?.shopIds).toEqual([
      "atelier-north",
      "30th-avenue-studio",
    ]);
  });

  it("lets a shop publish a photo or a Flash", () => {
    const state = createSeed();
    const actor = { role: "shop" as const, userId: "atelier-north" };
    const photo = createSocialPost(state, {
      image: "data:image/jpeg;base64,shop",
      caption: "Walk-ins this Saturday",
      placement: "",
      hashtags: ["studio"],
      artistName: "",
      taggedArtistIds: ["nova-reyes"],
    }, actor, "2026-11-12T16:00:00Z");
    expect(photo.error).toBeUndefined();
    expect(photo.state.posts[0]).toMatchObject({
      authorRole: "shop",
      authorId: "atelier-north",
      taggedArtistIds: ["nova-reyes"],
    });
    const flash = createSocialPost(state, {
      image: "",
      mediaType: "video",
      videoId: "flash-shop-1",
      caption: "A look around the Williamsburg room",
      placement: "",
      hashtags: [],
      artistName: "",
      taggedArtistIds: [],
    }, actor, "2026-11-12T17:00:00Z");
    expect(flash.error).toBeUndefined();
    expect(flash.state.posts[0]).toMatchObject({ mediaType: "video", videoId: "flash-shop-1" });
    expect(createSocialPost(state, {
      image: "data:image/jpeg;base64,shop",
      caption: "Closed shop",
      placement: "",
      hashtags: [],
      artistName: "",
      taggedArtistIds: [],
    }, { role: "shop", userId: "missing-shop" }, "2026-11-12T16:00:00Z").error).toBe("Only an active shop can publish community posts.");
  });

  it("lets an artist publish a post and tag another artist", () => {
    const state = createSeed();
    const result = createSocialPost(state, {
      image: "data:image/jpeg;base64,test",
      caption: "Collaborative sleeve",
      placement: "Upper arm",
      hashtags: ["collaboration"],
      artistName: "",
      taggedArtistIds: ["priya-shah", "nova-reyes"],
    }, { role: "artist", userId: "nova-reyes" }, "2026-11-11T16:00:00Z");
    expect(result.error).toBeUndefined();
    expect(result.state.posts[0]).toMatchObject({
      authorRole: "artist",
      authorId: "nova-reyes",
      taggedArtistIds: ["priya-shah"],
    });
  });

  it("creates a Flash post with local video metadata", () => {
    const state = createSeed();
    const draft = {
      image: "",
      mediaType: "video" as const,
      videoId: "flash-local-1",
      caption: "A quick look at this healed tattoo",
      placement: "Forearm",
      hashtags: ["healed"],
      artistName: "",
      taggedArtistIds: [],
    };
    const result = createSocialPost(state, draft, { role: "customer", userId: "maya-chen" }, "2026-11-25T18:00:00Z");
    expect(result.error).toBeUndefined();
    expect(result.state.posts[0]).toMatchObject({
      mediaType: "video",
      videoId: "flash-local-1",
      image: "",
    });
    expect(createSocialPost(state, { ...draft, videoId: undefined }, { role: "customer", userId: "maya-chen" }, "2026-11-25T18:00:00Z").error)
      .toBe("Choose a photo or Flash video for the post.");
  });

  it("lets signed-in members like and comment on published community posts", () => {
    const state = createSeed();
    const actor = { role: "customer" as const, userId: "maya-chen" };
    const postId = "post-maya-olive";
    const liked = togglePostLike(state, postId, actor);
    expect(liked.error).toBeUndefined();
    expect(liked.state.posts.find((post) => post.id === postId)?.likes).toContainEqual(actor);
    expect(togglePostLike(liked.state, postId, actor).state.posts.find((post) => post.id === postId)?.likes).not.toContainEqual(actor);

    const commented = addPostComment(state, postId, "  Looks amazing!  ", actor, "2026-11-12T12:00:00Z");
    expect(commented.error).toBeUndefined();
    expect(commented.state.posts.find((post) => post.id === postId)?.comments.at(-1)).toMatchObject({
      role: "customer",
      userId: "maya-chen",
      body: "Looks amazing!",
    });
    expect(addPostComment(state, postId, "  ", actor, "2026-11-12T12:00:00Z").error).toBe("Write a comment before posting.");
  });

  it("filters public artists and hides unlisted applications", () => {
    const artists = createSeed().artists;
    expect(filterArtists(artists, { q: "harbor" }).map((artist) => artist.id)).toEqual(["leo-marino"]);
    expect(filterArtists(artists, { q: "#fine-line" }).map((artist) => artist.id)).toContain("nova-reyes");
    expect(filterArtists(artists, { q: "Williamsburg nova" }).map((artist) => artist.id)).toEqual(["nova-reyes"]);
    expect(filterArtists(artists, { borough: "Queens" }).some((artist) => artist.id === "mina-park")).toBe(false);
    expect(filterArtists(artists, { borough: "Queens", includeUnlisted: true }).some((artist) => artist.id === "mina-park")).toBe(true);
    expect(filterArtists(artists, { price: "500-plus" }).map((artist) => artist.id)).toContain("julian-cho");
    expect(filterArtists(artists, { style: "fine-line" }).every((artist) => artist.verificationStatus === "approved")).toBe(true);
  });

  it("creates a pending request on an open slot", () => {
    const state = createSeed();
    const artistId = "sage-okonkwo";
    const date = state.artists.find((artist) => artist.id === artistId)?.availability.find((day) => day.date > "2026-11-10" && day.status === "open")?.date;
    expect(date).toBeTruthy();
    const time = slotsFor(state, artistId, date!)[0];
    expect(time).toBeTruthy();
    const result = createBookingRequest(
      state,
      {
        customerId: "maya-chen",
        artistId,
        serviceId: "svc-sage-okonkwo-small",
        idea: "A narrow geometric band that can be extended later.",
        placement: "Ankle",
        size: "Small (2–4 in)",
        references: [],
        requestedDate: date!,
        requestedTime: time,
        customerBudget: 220,
      },
      customer,
      now,
    );
    expect(result.error).toBeUndefined();
    expect(result.state.bookings[0]?.status).toBe("pending");
  });
});
