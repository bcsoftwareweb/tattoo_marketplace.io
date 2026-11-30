import { money } from "@/lib/format";
import type { Booking, CancellationPolicy, LateCancellationRule, Transaction } from "@/lib/types";

export const DEFAULT_CANCELLATION: CancellationPolicy = {
  noticeHours: 48,
  lateRule: "keep_deposit",
  keepPercent: 50,
  guidelines: "Cancel at least 48 hours before the appointment for a full deposit refund. A later cancellation keeps the deposit with the artist.",
};

export function cancellationPolicyFor(value: Partial<CancellationPolicy> | undefined): CancellationPolicy {
  const noticeHours = value?.noticeHours === 24 ? 24 : 48;
  const lateRule: LateCancellationRule =
    value?.lateRule === "keep_percent" || value?.lateRule === "full_refund" ? value.lateRule : "keep_deposit";
  const keepPercent = clampPercent(value?.keepPercent);
  const guidelines = value?.guidelines?.trim() || guidelinesFor(noticeHours, lateRule, keepPercent);
  return { noticeHours, lateRule, keepPercent, guidelines };
}

export function cancellationPolicyError(value: CancellationPolicy) {
  if (value.noticeHours !== 24 && value.noticeHours !== 48) return "Choose 24 or 48 hours of notice.";
  if (value.lateRule !== "keep_deposit" && value.lateRule !== "keep_percent" && value.lateRule !== "full_refund") {
    return "Choose what happens to the deposit on a late cancellation.";
  }
  if (value.lateRule === "keep_percent" && (!Number.isInteger(value.keepPercent) || value.keepPercent < 1 || value.keepPercent > 99)) {
    return "Choose a deposit percentage from 1 to 99.";
  }
  const guidelines = value.guidelines.trim();
  if (guidelines.length < 20) return "Write the cancellation guidelines in at least a sentence.";
  if (guidelines.length > 600) return "Keep the cancellation guidelines under 600 characters.";
  return null;
}

export function cancellationSummary(policy: CancellationPolicy) {
  const notice = `${policy.noticeHours} hours`;
  if (policy.lateRule === "full_refund") {
    return `Cancel at least ${notice} before the appointment for a full deposit refund. A later cancellation is refunded in full as well.`;
  }
  if (policy.lateRule === "keep_percent") {
    return `Cancel at least ${notice} before the appointment for a full deposit refund. A later cancellation keeps ${policy.keepPercent}% of the deposit with the artist and refunds the rest.`;
  }
  return `Cancel at least ${notice} before the appointment for a full deposit refund. A later cancellation keeps the full deposit with the artist.`;
}

export interface DepositSettlement {
  onTime: boolean;
  paid: number;
  retained: number;
  refund: number;
  refundCommission: number;
  refundNet: number;
}

export function settleCancellation(
  booking: Pick<Booking, "appointmentDate" | "appointmentTime">,
  policy: CancellationPolicy,
  transactions: readonly Pick<Transaction, "bookingId" | "type" | "amount" | "commission" | "artistNet">[],
  bookingId: string,
  now: string,
): DepositSettlement {
  const deposits = transactions.filter((item) => item.bookingId === bookingId && item.type === "deposit" && item.amount > 0);
  const paid = deposits.reduce((sum, item) => sum + item.amount, 0);
  const commissionPaid = deposits.reduce((sum, item) => sum + item.commission, 0);
  if (paid <= 0) return { onTime: givesNotice(booking, policy, now), paid: 0, retained: 0, refund: 0, refundCommission: 0, refundNet: 0 };
  const onTime = givesNotice(booking, policy, now);
  const retainPercent = onTime || policy.lateRule === "full_refund" ? 0 : policy.lateRule === "keep_percent" ? clampPercent(policy.keepPercent) : 100;
  const retained = Math.round((paid * retainPercent) / 100);
  const refund = paid - retained;
  const refundCommission = refund === 0 ? 0 : Math.round((commissionPaid * refund) / paid);
  return { onTime, paid, retained, refund, refundCommission, refundNet: refund - refundCommission };
}

export function cancellationOutcome(settlement: DepositSettlement) {
  if (settlement.paid <= 0) return "No deposit was paid.";
  if (settlement.refund <= 0) return `The ${money(settlement.paid)} deposit stays with the artist.`;
  if (settlement.retained <= 0) return `The ${money(settlement.paid)} deposit is refunded.`;
  return `${money(settlement.retained)} of the deposit stays with the artist. ${money(settlement.refund)} is refunded.`;
}

function givesNotice(booking: Pick<Booking, "appointmentDate" | "appointmentTime">, policy: CancellationPolicy, now: string) {
  const start = Date.parse(`${booking.appointmentDate}T${booking.appointmentTime}:00Z`);
  const current = Date.parse(now);
  if (!Number.isFinite(start) || !Number.isFinite(current)) return false;
  return (start - current) / 36e5 >= policy.noticeHours;
}

function clampPercent(value: number | undefined) {
  if (!Number.isFinite(value)) return 50;
  return Math.min(99, Math.max(1, Math.round(value ?? 50)));
}

function guidelinesFor(noticeHours: 24 | 48, lateRule: LateCancellationRule, keepPercent: number) {
  if (lateRule === "full_refund") {
    return `Please cancel at least ${noticeHours} hours ahead when you can. The deposit is refunded even if the cancellation is later than that.`;
  }
  if (lateRule === "keep_percent") {
    return `Cancel at least ${noticeHours} hours before the appointment for a full deposit refund. Inside that window, ${keepPercent}% of the deposit stays with the artist.`;
  }
  return `Cancel at least ${noticeHours} hours before the appointment for a full deposit refund. Inside that window, the deposit stays with the artist.`;
}
