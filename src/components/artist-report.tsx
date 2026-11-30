"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useDemo } from "@/context/demo-context";
import { Area, Button, Field } from "@/components/ui";

export function ArtistReport({ artistId, artistName, slug }: { artistId: string; artistName: string; slug: string }) {
  const { state, session, toast, reportArtist } = useDemo();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const pending = session?.role === "customer"
    ? state.reports.find((report) => report.type === "account" && report.targetId === artistId && report.reporterId === session.userId && report.status === "open")
    : null;

  function start() {
    if (!session) {
      router.push(`/login?next=${encodeURIComponent(`/artists/${slug}`)}`);
      return;
    }
    if (session.role !== "customer") {
      toast("Sign in with a customer account to report an artist.");
      return;
    }
    setOpen(true);
  }

  if (pending) {
    return <p className="mt-4 text-sm text-mute">Your report about {artistName} is with an administrator.</p>;
  }

  if (!open) {
    return <Button type="button" variant="ghost" onClick={start}>Report artist</Button>;
  }

  return (
    <form
      className="mt-4 grid max-w-xl gap-3 border border-line bg-white p-4"
      onSubmit={(event) => {
        event.preventDefault();
        const error = reportArtist(artistId, reason);
        if (!error) {
          setReason("");
          setOpen(false);
        }
      }}
    >
      <Field label={`Report ${artistName}`} hint="An administrator reads this and decides what to do. The artist is not shown your name.">
        <Area value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} required placeholder="Describe what happened." />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit">Send report</Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </form>
  );
}
