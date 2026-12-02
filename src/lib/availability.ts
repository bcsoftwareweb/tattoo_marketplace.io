import { DEMO_TODAY, TIME_SLOTS } from "@/lib/constants";
import { weekdayIndex } from "@/lib/format";
import type { Artist, ArtistSchedule, Booking, CalendarHold, DayBreak, Service } from "@/lib/types";

const MINIMUM_APPOINTMENT_MINUTES = 90;

type SlotBooking = Pick<Booking, "artistId" | "appointmentDate" | "appointmentTime" | "status"> & Partial<Pick<Booking, "durationMinutes">>;
type SlotService = Pick<Service, "id" | "durationMinutes">;
type SlotArtist = Pick<Artist, "id" | "availability" | "workingHours">;

export function holdsAppointmentSlot(booking: Pick<Booking, "status">) {
  return booking.status === "confirmed" || booking.status === "completed" || booking.status === "disputed";
}

function normalizedDuration(duration: number | undefined) {
  return typeof duration === "number" && Number.isFinite(duration) && duration > 0
    ? Math.max(MINIMUM_APPOINTMENT_MINUTES, Math.round(duration))
    : MINIMUM_APPOINTMENT_MINUTES;
}

export function appointmentDurationForService(serviceId: string | null, services: readonly SlotService[]) {
  return normalizedDuration(services.find((service) => service.id === serviceId)?.durationMinutes);
}

function minutesFromTime(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

export interface SlotRules {
  bufferMinutes?: number;
  minimumNoticeHours?: number;
  bookingWindowDays?: number;
  busy?: readonly CalendarHold[];
  breaks?: readonly DayBreak[];
  now?: string;
}

export function appointmentSlotsForDate(
  artist: SlotArtist,
  date: string,
  bookings: readonly SlotBooking[],
  durationMinutes = MINIMUM_APPOINTMENT_MINUTES,
  today = DEMO_TODAY,
  rules?: SlotRules,
) {
  const day = artist.availability.find((item) => item.date === date);
  const hours = artist.workingHours.find((item) => item.day === weekdayIndex(date));
  if (date < today || !day || day.status !== "open" || !hours || hours.closed) {
    return { scheduled: [] as string[], available: [] as string[] };
  }

  const duration = normalizedDuration(durationMinutes);
  const open = minutesFromTime(hours.open);
  const close = minutesFromTime(hours.close);
  const scheduled = TIME_SLOTS.filter((slot) => {
    const start = minutesFromTime(slot);
    return start >= open && start + duration <= close;
  });
  const heldAppointments = bookings
    .filter((booking) => booking.artistId === artist.id && booking.appointmentDate === date && holdsAppointmentSlot(booking))
    .map((booking) => {
      const start = minutesFromTime(booking.appointmentTime);
      return { start, end: start + normalizedDuration(booking.durationMinutes) };
    });

  const buffer = clampMinutes(rules?.bufferMinutes, 0, 180);
  const held = [
    ...heldAppointments.map((item) => ({ start: item.start, end: item.end + buffer })),
    ...(rules?.busy ?? [])
      .filter((item) => item.date === date && item.start < item.end)
      .map((item) => ({ start: minutesFromTime(item.start), end: minutesFromTime(item.end) + buffer })),
    ...(rules?.breaks ?? [])
      .filter((item) => item.day === weekdayIndex(date) && item.start < item.end)
      .map((item) => ({ start: minutesFromTime(item.start), end: minutesFromTime(item.end) + buffer })),
  ];
  const noticeHours = clampMinutes(rules?.minimumNoticeHours, 0, 24 * 30);
  const windowDays = rules?.bookingWindowDays && rules.bookingWindowDays > 0 ? Math.min(3650, Math.round(rules.bookingWindowDays)) : 0;
  const earliest = noticeHours > 0 ? Date.parse(rules?.now ?? `${today}T00:00:00Z`) + noticeHours * 60 * 60 * 1000 : 0;
  const latestDate = windowDays > 0 ? addDaysUtc(today, windowDays) : "";

  const available = scheduled.filter((slot) => {
    const start = minutesFromTime(slot);
    const end = start + duration;
    if (end + buffer > close) return false;
    if (latestDate && date > latestDate) return false;
    if (earliest && Date.parse(`${date}T${slot}:00Z`) < earliest) return false;
    return !held.some((item) => start < item.end && item.start < end);
  });

  return { scheduled, available };
}

function clampMinutes(value: number | undefined, min: number, max: number) {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function addDaysUtc(date: string, days: number) {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

export function scheduleRules(artist: Pick<Artist, "schedule" | "calendarHolds">): SlotRules | undefined {
  const schedule: ArtistSchedule | undefined = artist.schedule;
  const busy = artist.calendarHolds ?? [];
  if (!schedule && !busy.length) return undefined;
  return {
    bufferMinutes: schedule?.bufferMinutes,
    minimumNoticeHours: schedule?.minimumNoticeHours,
    bookingWindowDays: schedule?.bookingWindowDays,
    breaks: schedule?.breaks,
    busy,
  };
}

export type AppointmentDaySlots = ReturnType<typeof appointmentSlotsForDate>;
