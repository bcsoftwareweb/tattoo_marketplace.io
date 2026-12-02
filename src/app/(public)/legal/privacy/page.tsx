import Link from "next/link";
import { OpenCookiePreferences } from "@/components/cookie-consent";

export const metadata = { title: "Privacy Policy" };

export default function Page() {
  return (
    <article className="mx-auto max-w-3xl px-5 py-16 text-sm leading-7 md:px-8">
      <p className="text-xs uppercase tracking-[0.16em] text-mute">Draft for legal review</p>
      <h1 className="mt-3 font-display text-4xl">Privacy Policy</h1>
      <p className="mt-6 text-mute">Blackline saves your account, saved pieces, messages, and bookings on this device. Card details entered at checkout are not stored. Clearing site data in your browser removes everything Blackline saved.</p>
      <p className="mt-4 text-mute">This page is a draft for the marketplace owner and a lawyer to review. It describes the demo as it works now. It is not a claim that the marketplace is legally compliant.</p>
      <h2 className="mt-8 font-display text-2xl">Accounts</h2>
      <p className="mt-3 text-mute">Sign-in is kept in this browser. There is no separate account server in this demo, and the sign-in record is not a cookie. Customers, artists, shops, and administrators use that same browser session. Cookie preferences do not change who can sign in.</p>
      <h2 className="mt-8 font-display text-2xl">Payments</h2>
      <p className="mt-3 text-mute">Checkout asks for a card number only to practice the booking form. The number is not sent to Stripe or another payment company, and it is not saved. A live card payment would bring that company’s own tools, including any cookies it sets, and those need their own review before they are turned on.</p>
      <h2 className="mt-8 font-display text-2xl">Optional preferences</h2>
      <p className="mt-3 text-mute">Saved artwork and recent searches wait for your permission. Analytics and advertising categories exist so a future tool can ask first. Neither tool is installed, so allowing them does not collect anything. The <Link className="underline" href="/legal/cookies">Cookie Policy</Link> lists each category.</p>
      <p className="mt-8"><OpenCookiePreferences className="underline">Cookie preferences</OpenCookiePreferences></p>
    </article>
  );
}
