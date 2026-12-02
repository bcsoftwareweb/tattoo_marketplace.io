import { OpenCookiePreferences } from "@/components/cookie-consent";

export const metadata = { title: "Cookie Policy" };

export default function Page() {
  return (
    <article className="mx-auto max-w-3xl px-5 py-16 text-sm leading-7 md:px-8">
      <p className="text-xs uppercase tracking-[0.16em] text-mute">Draft for legal review</p>
      <h1 className="mt-3 font-display text-4xl">Cookie Policy</h1>
      <p className="mt-6 text-mute">This page describes the browser storage BLACKLINE uses today. It is a draft for the marketplace owner and a lawyer to review. It is not a statement that the marketplace meets any privacy law.</p>
      <h2 className="mt-8 font-display text-2xl">What is stored</h2>
      <p className="mt-3 text-mute">BLACKLINE does not set a tracking cookie. Sign-in, the demo marketplace, and your privacy choice are kept in this browser’s local storage. Optional choices stay off until you allow them.</p>
      <h2 className="mt-8 font-display text-2xl">Strictly necessary</h2>
      <p className="mt-3 text-mute">Your sign-in, the account you create on this device, and the marketplace data for this demo stay available so the site can work. The record of your privacy choice is stored the same way. These cannot be turned off from Cookie preferences. They are not shared with an analytics or advertising company.</p>
      <h2 className="mt-8 font-display text-2xl">Functional</h2>
      <p className="mt-3 text-mute">Saved artwork and recent searches are remembered on this device only after you allow functional preferences. Rejecting or withdrawing that choice stops the site from reading or saving them. Older saved entries remain on the device until you clear site data, and they are not used while the choice is off.</p>
      <h2 className="mt-8 font-display text-2xl">Analytics and advertising</h2>
      <p className="mt-3 text-mute">No analytics provider and no advertising tool is installed. Allowing those categories does not start any collection. A provider can be added later only behind the same choice.</p>
      <h2 className="mt-8 font-display text-2xl">How long the choice lasts</h2>
      <p className="mt-3 text-mute">A privacy choice is kept for 180 days. After that, or if the choice format changes, BLACKLINE asks again. You can change it at any time.</p>
      <p className="mt-8"><OpenCookiePreferences className="underline">Cookie preferences</OpenCookiePreferences></p>
    </article>
  );
}
