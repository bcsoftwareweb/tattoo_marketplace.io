"use client";

import { useState } from "react";
import { useDemo } from "@/context/demo-context";
import { calendarConnection } from "@/lib/calendar/connection";
import { WEEKDAYS } from "@/lib/constants";
import type { Artist, ArtistSchedule, DayBreak } from "@/lib/types";
import { Button, Field, TextInput } from "@/components/ui";

const emptySchedule: ArtistSchedule = { bufferMinutes: 0, minimumNoticeHours: 0, bookingWindowDays: 90, breaks: [] };

export function AppointmentsAvailability({ artist }: { artist: Artist }) {
  const { saveSchedule, addHold, removeHold } = useDemo();
  const connection = calendarConnection();
  const [schedule, setSchedule] = useState<ArtistSchedule>(artist.schedule ?? emptySchedule);
  const [hold, setHold] = useState({ date: "", start: "13:00", end: "14:00" });
  const [dayBreak, setDayBreak] = useState<DayBreak>({ day: 1, start: "13:00", end: "14:00" });
  const [note, setNote] = useState("");
  const approved = artist.verificationStatus === "approved";

  return (
    <section className="grid gap-4 border border-line bg-white p-5">
      <div className="flex items-start gap-4">
        <CalendarMark />
        <div>
          <h2 className="font-display text-2xl">Appointments &amp; Availability</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-mute">Connect Google Calendar when it is available, and set the hours customers can book. Private events stay private. Customers only see whether a time is open.</p>
        </div>
      </div>

      <div className="grid gap-3 border border-line p-4">
        <p className="text-sm font-medium">Connect Google Calendar</p>
        <p className="text-sm leading-6 text-mute">{connection.detail}</p>
        <ul className="grid gap-1 text-sm text-mute">
          <li>See when you are busy, without reading the names of private events.</li>
          <li>Add, move, and remove only the appointments booked on BLACKLINE.</li>
        </ul>
        <p className="text-sm">Status: Not connected</p>
        {approved ? (
          <div>
            <Button type="button" onClick={() => setNote(connection.detail)}>Connect Google Calendar</Button>
          </div>
        ) : (
          <p className="text-sm">Google Calendar can be connected after this artist is approved.</p>
        )}
        {note ? <p role="status" className="text-sm">{note}</p> : null}
      </div>

      <form className="grid gap-4 sm:grid-cols-3" onSubmit={(event) => { event.preventDefault(); if (approved) saveSchedule(schedule); }}>
        <Field label="Appointment buffer">
          <select className="h-11 w-full border border-line bg-white px-3 text-sm" value={schedule.bufferMinutes} onChange={(event) => setSchedule({ ...schedule, bufferMinutes: Number(event.target.value) })}>
            {[0, 15, 30, 45, 60].map((minutes) => <option key={minutes} value={minutes}>{minutes === 0 ? "No buffer" : `${minutes} minutes`}</option>)}
          </select>
        </Field>
        <Field label="Minimum notice">
          <select className="h-11 w-full border border-line bg-white px-3 text-sm" value={schedule.minimumNoticeHours} onChange={(event) => setSchedule({ ...schedule, minimumNoticeHours: Number(event.target.value) })}>
            <option value={0}>No extra notice</option>
            <option value={24}>24 hours</option>
            <option value={48}>48 hours</option>
          </select>
        </Field>
        <Field label="Booking window">
          <select className="h-11 w-full border border-line bg-white px-3 text-sm" value={schedule.bookingWindowDays} onChange={(event) => setSchedule({ ...schedule, bookingWindowDays: Number(event.target.value) })}>
            {[14, 30, 60, 90].map((days) => <option key={days} value={days}>{days} days ahead</option>)}
          </select>
        </Field>
        <div className="sm:col-span-3 grid gap-3 border border-line p-4">
          <p className="text-sm font-medium">Breaks</p>
          <p className="text-sm text-mute">A break repeats every week. Customers only see that the time is unavailable.</p>
          <div className="grid gap-3 sm:grid-cols-[1fr_8rem_8rem_auto] sm:items-end">
            <Field label="Day">
              <select className="h-11 w-full border border-line bg-white px-3 text-sm" value={dayBreak.day} onChange={(event) => setDayBreak({ ...dayBreak, day: Number(event.target.value) })}>
                {WEEKDAYS.map((name, day) => <option key={name} value={day}>{name}</option>)}
              </select>
            </Field>
            <Field label="From">
              <TextInput type="time" value={dayBreak.start} onChange={(event) => setDayBreak({ ...dayBreak, start: event.target.value })} />
            </Field>
            <Field label="Until">
              <TextInput type="time" value={dayBreak.end} onChange={(event) => setDayBreak({ ...dayBreak, end: event.target.value })} />
            </Field>
            <Button type="button" variant="secondary" disabled={!approved} onClick={() => setSchedule({ ...schedule, breaks: [...schedule.breaks, dayBreak] })}>Add break</Button>
          </div>
          {schedule.breaks.length ? (
            <ul className="border border-line">
              {schedule.breaks.map((item, index) => (
                <li key={`${item.day}-${item.start}-${index}`} className="flex items-center justify-between gap-3 border-b border-line px-3 py-2 text-sm last:border-b-0">
                  <span>{WEEKDAYS[item.day]} · {item.start}–{item.end}</span>
                  <Button type="button" variant="ghost" onClick={() => setSchedule({ ...schedule, breaks: schedule.breaks.filter((_, itemIndex) => itemIndex !== index) })}>Remove</Button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <div className="sm:col-span-3">
          <Button type="submit" disabled={!approved}>Save appointment rules</Button>
        </div>
      </form>

      <form className="grid gap-3 sm:grid-cols-[1fr_8rem_8rem_auto] sm:items-end" onSubmit={(event) => { event.preventDefault(); if (approved) addHold(hold); }}>
        <Field label="Hold a private time">
          <TextInput type="date" value={hold.date} min="2026-11-10" onChange={(event) => setHold({ ...hold, date: event.target.value })} required />
        </Field>
        <Field label="From">
          <TextInput type="time" value={hold.start} onChange={(event) => setHold({ ...hold, start: event.target.value })} required />
        </Field>
        <Field label="Until">
          <TextInput type="time" value={hold.end} onChange={(event) => setHold({ ...hold, end: event.target.value })} required />
        </Field>
        <Button type="submit" variant="secondary" disabled={!approved}>Hold time</Button>
      </form>
      {(artist.calendarHolds ?? []).length ? (
        <ul className="border border-line">
          {artist.calendarHolds?.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 border-b border-line px-3 py-2 text-sm last:border-b-0">
              <span>{item.date} · {item.start}–{item.end}</span>
              <Button type="button" variant="ghost" onClick={() => removeHold(item.id)}>Remove</Button>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-mute">No private times are held. Customers will not see a name or a reason, only that the time is unavailable.</p>}
    </section>
  );
}

function CalendarMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-10 w-10 shrink-0">
      <rect x="3" y="5" width="18" height="16" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M3 9h18M8 3v4M16 3v4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
