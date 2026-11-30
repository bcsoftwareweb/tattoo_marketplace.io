import { describe, expect, it } from "vitest";
import { setReportStatus, submitArtistReport, suspendReportedArtist } from "@/lib/mutations";
import { createSeed } from "@/lib/seed";
import type { Actor } from "@/lib/types";

const customer: Actor = { role: "customer", userId: "maya-chen" };
const artist: Actor = { role: "artist", userId: "nova-reyes" };
const admin: Actor = { role: "admin", userId: "avery-quinn" };
const now = "2026-11-12T16:00:00Z";
const reason = "The appointment was missed and messages went unanswered for more than a week.";

describe("artist reports", () => {
  it("sends a customer report to the administrator", () => {
    const result = submitArtistReport(createSeed(), "marco-ruiz", reason, customer, now);
    expect(result.error).toBeUndefined();
    const report = result.state.reports.find((item) => item.id === result.id);
    expect(report).toMatchObject({
      type: "account",
      targetId: "marco-ruiz",
      targetLabel: "Marco Ruiz",
      reporterId: "maya-chen",
      status: "open",
    });
    expect(result.state.notifications[0]).toMatchObject({ userId: "avery-quinn", role: "admin", href: "/admin/marketplace" });
  });

  it("rejects a short report and a second open report", () => {
    const state = createSeed();
    expect(submitArtistReport(state, "marco-ruiz", "Too short.", customer, now).error).toBeTruthy();
    const filed = submitArtistReport(state, "marco-ruiz", reason, customer, now);
    expect(submitArtistReport(filed.state, "marco-ruiz", reason, customer, now).error).toContain("open report");
  });

  it("rejects an artist account", () => {
    expect(submitArtistReport(createSeed(), "marco-ruiz", reason, artist, now).error).toContain("customer");
  });

  it("lets an administrator dismiss or close a report", () => {
    const filed = submitArtistReport(createSeed(), "marco-ruiz", reason, customer, now);
    const reportId = filed.id ?? "";
    const dismissed = setReportStatus(filed.state, reportId, "dismissed", admin, now);
    expect(dismissed.state.reports.find((item) => item.id === reportId)?.status).toBe("dismissed");
    expect(setReportStatus(dismissed.state, reportId, "reviewed", admin, now).error).toContain("closed");
  });

  it("suspends the artist and closes the report together", () => {
    const filed = submitArtistReport(createSeed(), "marco-ruiz", reason, customer, now);
    const result = suspendReportedArtist(filed.state, filed.id ?? "", admin, now);
    expect(result.error).toBeUndefined();
    expect(result.state.artists.find((item) => item.id === "marco-ruiz")?.verificationStatus).toBe("suspended");
    expect(result.state.reports.find((item) => item.id === filed.id)?.status).toBe("reviewed");
  });

  it("does not let a customer close a report", () => {
    const filed = submitArtistReport(createSeed(), "marco-ruiz", reason, customer, now);
    expect(setReportStatus(filed.state, filed.id ?? "", "dismissed", customer, now).error).toContain("administrator");
  });
});
