import { describe, expect, it } from "vitest";
import { appointmentSlotsForDate } from "@/lib/availability";
import { calendarConnection } from "@/lib/calendar/connection";
import { addCalendarHold, createBookingRequest, slotsFor, updateArtistSchedule } from "@/lib/mutations";
import { createSeed } from "@/lib/seed";
import { weekdayIndex } from "@/lib/format";

const date = "2026-11-18";

function artist() {
  return {
    id: "nova-reyes",
    availability: [{ date, status: "open" as const }],
    workingHours: [{ day: weekdayIndex(date), closed: false, open: "10:00", close: "18:00" }],
  };
}

describe("appointment availability", () => {
  it("hides a personal appointment without exposing what it is", () => {
    const slots = appointmentSlotsForDate(artist(), date, [], 90, "2026-11-10", {
      busy: [{ id: "hold-1", date, start: "13:00", end: "14:00" }],
    });
    expect(slots.available).not.toContain("12:30");
    expect(slots.available).toContain("14:00");
    expect(JSON.stringify(slots)).not.toContain("dentist");
  });

  it("keeps a buffer after a sitting and inside the working day", () => {
    const sitting = { artistId: "nova-reyes", appointmentDate: date, appointmentTime: "11:00", status: "confirmed" as const };
    const open = appointmentSlotsForDate(artist(), date, [sitting], 90, "2026-11-10");
    const buffered = appointmentSlotsForDate(artist(), date, [sitting], 90, "2026-11-10", { bufferMinutes: 30 });
    expect(open.available).toContain("12:30");
    expect(buffered.available).not.toContain("12:30");
  });

  it("hides a weekly break", () => {
    const slots = appointmentSlotsForDate(artist(), date, [], 90, "2026-11-10", {
      breaks: [{ day: weekdayIndex(date), start: "13:00", end: "14:00" }],
    });
    expect(slots.available).not.toContain("12:30");
    expect(slots.available).toContain("14:00");
  });

  it("respects notice and how far ahead a chair can be booked", () => {
    const soon = appointmentSlotsForDate(artist(), date, [], 90, "2026-11-10", {
      minimumNoticeHours: 24,
      now: "2026-11-18T10:30:00Z",
    });
    expect(soon.available).not.toContain("11:00");
    const laterArtist = {
      ...artist(),
      availability: [{ date: "2026-11-20", status: "open" as const }],
      workingHours: [{ day: weekdayIndex("2026-11-20"), closed: false, open: "10:00", close: "18:00" }],
    };
    const openLater = appointmentSlotsForDate(laterArtist, "2026-11-20", [], 90, "2026-11-10");
    const later = appointmentSlotsForDate(laterArtist, "2026-11-20", [], 90, "2026-11-10", { bookingWindowDays: 1 });
    expect(openLater.available.length).toBeGreaterThan(0);
    expect(later.available).toEqual([]);
  });

  it("does not let a customer hold an artist's private time", () => {
    const result = addCalendarHold(createSeed(), "nova-reyes", { date, start: "13:00", end: "14:00" }, { role: "customer", userId: "maya-chen" });
    expect(result.error).toBe("You can only edit your own calendar.");
  });

  it("blocks a booking that lands on a held time", () => {
    const state = createSeed();
    const openDate = state.artists.find((item) => item.id === "nova-reyes")?.availability.find((day) => slotsFor(state, "nova-reyes", day.date).includes("11:00"))?.date;
    expect(openDate).toBeTruthy();
    const held = addCalendarHold(state, "nova-reyes", { date: openDate!, start: "11:00", end: "13:00" }, { role: "artist", userId: "nova-reyes" });
    expect(slotsFor(held.state, "nova-reyes", openDate!)).not.toContain("11:00");
    const request = createBookingRequest(held.state, {
      artistId: "nova-reyes",
      customerId: "maya-chen",
      serviceId: "svc-nova-reyes-small",
      idea: "A small floral for the forearm, drawn to follow the arm.",
      placement: "Forearm",
      size: "Small (2–4 in)",
      references: [],
      requestedDate: openDate!,
      requestedTime: "11:00",
      customerBudget: 300,
    }, { role: "customer", userId: "maya-chen" }, "2026-11-12T12:00:00Z");
    expect(request.error).toBe("That date and time are not open.");
  });

  it("lets only the approved artist save appointment rules", () => {
    const saved = updateArtistSchedule(createSeed(), "nova-reyes", {
      bufferMinutes: 30,
      minimumNoticeHours: 24,
      bookingWindowDays: 30,
      breaks: [{ day: 1, start: "13:00", end: "14:00" }],
    }, { role: "artist", userId: "nova-reyes" });
    expect(saved.error).toBeUndefined();
    expect(saved.state.artists.find((item) => item.id === "nova-reyes")?.schedule).toEqual({
      bufferMinutes: 30,
      minimumNoticeHours: 24,
      bookingWindowDays: 30,
      breaks: [{ day: 1, start: "13:00", end: "14:00" }],
    });
  });

  it("never reports a Google Calendar connection from the static site", () => {
    expect(calendarConnection().connected).toBe(false);
    expect(calendarConnection().email).toBe("");
  });
});
