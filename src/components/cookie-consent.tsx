"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { useConsent } from "@/context/consent-context";
import { OPEN_COOKIE_PREFERENCES, type ConsentChoices } from "@/lib/consent";

const optionalOff: ConsentChoices = { functional: false, analytics: false, advertising: false };

export function CookieConsent() {
  const { ready, consent, acceptAll, rejectOptional, savePreferences } = useConsent();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ConsentChoices>(optionalOff);
  const titleId = useId();

  useEffect(() => {
    const show = () => {
      setDraft(consent ? { functional: consent.functional, analytics: consent.analytics, advertising: consent.advertising } : optionalOff);
      setOpen(true);
    };
    window.addEventListener(OPEN_COOKIE_PREFERENCES, show);
    return () => window.removeEventListener(OPEN_COOKIE_PREFERENCES, show);
  }, [consent]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!ready) return null;

  function choose(next: ConsentChoices) {
    savePreferences(next);
    setOpen(false);
  }

  return (
    <>
      {!consent && !open ? (
        <section
          aria-label="Your Privacy Matters"
          className="fixed inset-x-3 z-40 border border-[#d4d4d4] bg-[#ffffff] p-4 text-[#151515] shadow-none max-md:bottom-[calc(3.5rem+env(safe-area-inset-bottom))] md:inset-x-auto md:right-6 md:bottom-6 md:w-[28rem]"
        >
          <h2 className="font-display text-xl">Your Privacy Matters</h2>
          <p className="mt-2 text-sm leading-6 text-[#5c5c5c]">We use cookies and similar technologies to keep the marketplace secure, improve your experience, and understand how our platform is used.</p>
          <p className="mt-3 flex gap-4 text-sm">
            <Link href="/legal/privacy" className="underline">Privacy Policy</Link>
            <Link href="/legal/cookies" className="underline">Cookie Policy</Link>
          </p>
          <div className="mt-4 grid gap-2 sm:grid-cols-3">
            <button type="button" className={choiceButton} onClick={() => { acceptAll(); setOpen(false); }}>Accept All</button>
            <button type="button" className={choiceButton} onClick={() => { rejectOptional(); setOpen(false); }}>Reject Optional</button>
            <button type="button" className={choiceButton} onClick={() => { setDraft(optionalOff); setOpen(true); }}>Customize Preferences</button>
          </div>
        </section>
      ) : null}
      {open ? (
        <div className="fixed inset-0 z-[70] grid place-items-end bg-[#151515]/50 p-3 sm:place-items-center" role="presentation" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto border border-[#d4d4d4] bg-[#ffffff] p-5 text-[#151515]"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id={titleId} className="font-display text-2xl">Cookie preferences</h2>
            <p className="mt-2 text-sm leading-6 text-[#5c5c5c]">Choose what this browser may remember. You can change this later from the footer.</p>
            <ul className="mt-5 grid gap-3">
              <Preference
                title="Strictly necessary"
                body="Keeps you signed in on this device and remembers this choice. Always on."
                checked
                disabled
                onChange={() => undefined}
              />
              <Preference
                title="Functional"
                body="Remembers saved artwork and recent searches on this device."
                checked={draft.functional}
                onChange={(functional) => setDraft({ ...draft, functional })}
              />
              <Preference
                title="Analytics"
                body="Reserved for a future look at how the marketplace is used. Nothing is collected now."
                checked={draft.analytics}
                onChange={(analytics) => setDraft({ ...draft, analytics })}
              />
              <Preference
                title="Advertising"
                body="Reserved for a future advertising choice. No advertising tools are installed."
                checked={draft.advertising}
                onChange={(advertising) => setDraft({ ...draft, advertising })}
              />
            </ul>
            <div className="mt-5 grid gap-2 sm:grid-cols-3">
              <button type="button" className={choiceButton} onClick={() => choose(draft)}>Save Preferences</button>
              <button type="button" className={choiceButton} onClick={() => { acceptAll(); setOpen(false); }}>Accept All</button>
              <button type="button" className={choiceButton} onClick={() => { rejectOptional(); setOpen(false); }}>Reject Optional</button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

export function OpenCookiePreferences({ className, children, onOpen }: { className?: string; children: React.ReactNode; onOpen?: () => void }) {
  return <button type="button" className={className} onClick={() => { window.dispatchEvent(new Event(OPEN_COOKIE_PREFERENCES)); onOpen?.(); }}>{children}</button>;
}

const choiceButton = "h-11 border border-[#d4d4d4] bg-[#ffffff] px-3 text-sm text-[#151515] hover:border-[#151515]";

function Preference({
  title,
  body,
  checked,
  disabled,
  onChange,
}: {
  title: string;
  body: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  const id = useId();
  return (
    <li className="border border-[#d4d4d4] p-3">
      <div className="flex items-center justify-between gap-4">
        <label id={id} className="text-sm font-medium">{title}</label>
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-labelledby={id}
          disabled={disabled}
          className={`relative h-6 w-11 shrink-0 border border-[#d4d4d4] ${checked ? "bg-[#151515]" : "bg-[#ffffff]"} disabled:opacity-70`}
          onClick={() => onChange(!checked)}
        >
          <span className={`absolute top-0.5 h-4 w-4 ${checked ? "right-0.5 bg-[#ffffff]" : "left-0.5 bg-[#151515]"}`} />
        </button>
      </div>
      <p className="mt-2 text-sm leading-6 text-[#5c5c5c]">{body}</p>
    </li>
  );
}
