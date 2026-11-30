import { describe, expect, it } from "vitest";
import { transitionBooking } from "@/lib/booking";
import { cancellationSummary } from "@/lib/cancellation";
import { depositSplit } from "@/lib/money";
import { updateCancellationPolicy } from "@/lib/mutations";
import { createSeed } from "@/lib/seed";
import type { Actor, Booking, CancellationPolicy, PlatformSettings, Transaction } from "@/lib/types";

const settings: PlatformSettings = {
  commissionPercent: 12,
  bookingPolicy: "Hold the appointment time after the simulated deposit.",
  cancellationPolicy: "Artists set their own notice.",
  platformName: "BLACKLINE",
  supportEmail: "hello@blackline.demo",
  tagline: "Index",
  city: "New York",
};

const artist: Actor = { role: "artist", userId: "nova-reyes" };
const customer: Actor = { role: "customer", userId: "maya-chen" };
const now = "2026-11-10T18:00:00Z";

function policy(overrides: Partial<CancellationPolicy> = {}): CancellationPolicy {
  return {
    noticeHours: 48,
    lateRule: "keep_deposit",
    keepPercent: 50,
    guidelines: "Cancel at least 48 hours before the appointment for a full deposit refund.",
    ...overrides,
  };
}

function confirmed(overrides: Partial<Booking> = {}): Booking {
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
    quote: 400,
    deposit: 120,
    customerBudget: 400,
    artistNote: "",
    status: "confirmed",
    history: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function paidDeposit(): Transaction {
  const split = depositSplit(400, 120, 12);
  return {
    id: "tx-deposit",
    bookingId: "bk-test",
    customerId: "maya-chen",
    artistId: "nova-reyes",
    type: "deposit",
    amount: split.amount,
    commission: split.commission,
    artistNet: split.artistNet,
    createdAt: now,
    note: "Deposit paid at checkout.",
  };
}

describe("artist cancellation rules", () => {
  it("refunds the deposit when the customer gives the required notice", () => {
    const result = transitionBooking(
      confirmed(),
      { type: "cancel", note: "Plans changed." },
      customer,
      settings,
      [paidDeposit()],
      now,
      policy(),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.booking.status).toBe("cancelled");
    expect(result.transactions[0]).toMatchObject({ type: "refund", amount: -120, commission: -14, artistNet: -106 });
    expect(result.booking.history.at(-1)?.note).toContain("refunded");
  });

  it("keeps the deposit, a percentage, or refunds it when the cancellation is late", () => {
    const late = confirmed({ appointmentDate: "2026-11-11", appointmentTime: "11:00", requestedDate: "2026-11-11", requestedTime: "11:00" });
    const kept = transitionBooking(late, { type: "cancel", note: "Too soon." }, customer, settings, [paidDeposit()], now, policy({ lateRule: "keep_deposit" }));
    expect(kept.ok).toBe(true);
    if (!kept.ok) return;
    expect(kept.transactions).toEqual([]);
    expect(kept.booking.history.at(-1)?.note).toContain("stays with the artist");

    const half = transitionBooking(late, { type: "cancel", note: "Too soon." }, customer, settings, [paidDeposit()], now, policy({ lateRule: "keep_percent", keepPercent: 50 }));
    expect(half.ok).toBe(true);
    if (!half.ok) return;
    expect(half.transactions[0]).toMatchObject({ amount: -60, commission: -7, artistNet: -53 });

    const forgiven = transitionBooking(late, { type: "cancel", note: "Too soon." }, customer, settings, [paidDeposit()], now, policy({ lateRule: "full_refund" }));
    expect(forgiven.ok).toBe(true);
    if (!forgiven.ok) return;
    expect(forgiven.transactions[0]?.amount).toBe(-120);
  });

  it("uses 24 hours as enough notice when that is the artist's rule", () => {
    const booking = confirmed({ appointmentDate: "2026-11-12", appointmentTime: "11:00" });
    const within48 = transitionBooking(booking, { type: "cancel", note: "" }, customer, settings, [paidDeposit()], now, policy({ noticeHours: 48, lateRule: "keep_deposit" }));
    const within24 = transitionBooking(booking, { type: "cancel", note: "" }, customer, settings, [paidDeposit()], now, policy({ noticeHours: 24, lateRule: "keep_deposit" }));
    expect(within48.ok && within48.transactions).toEqual([]);
    expect(within24.ok && within24.transactions[0]?.amount).toBe(-120);
  });

  it("does not invent a refund when no deposit was paid", () => {
    const result = transitionBooking(
      confirmed({ status: "pending", quote: null, deposit: null }),
      { type: "cancel", note: "" },
      customer,
      settings,
      [],
      now,
      policy(),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.transactions).toEqual([]);
    expect(result.booking.history.at(-1)?.note).toContain("No deposit was paid.");
  });

  it("lets an artist save their own notice and deposit rule", () => {
    const state = createSeed();
    const saved = updateCancellationPolicy(
      state,
      "nova-reyes",
      policy({ noticeHours: 24, lateRule: "keep_percent", keepPercent: 40, guidelines: "A day of notice gets the deposit back. Later than that, I keep 40 percent." }),
      artist,
    );
    expect(saved.error).toBeUndefined();
    expect(saved.state.artists.find((item) => item.id === "nova-reyes")?.cancellation).toMatchObject({
      noticeHours: 24,
      lateRule: "keep_percent",
      keepPercent: 40,
    });
    expect(cancellationSummary(saved.state.artists.find((item) => item.id === "nova-reyes")!.cancellation)).toContain("24 hours");
    const rejected = updateCancellationPolicy(state, "nova-reyes", policy({ lateRule: "keep_percent", keepPercent: 0 }), artist);
    expect(rejected.error).toMatch(/percentage/);
  });
});
