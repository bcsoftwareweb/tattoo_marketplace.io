import type { Metadata } from "next";
import { Inter, Space_Grotesk, Syne } from "next/font/google";
import { CookieConsent } from "@/components/cookie-consent";
import { ConsentProvider } from "@/context/consent-context";
import { DemoProvider } from "@/context/demo-context";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const space = Space_Grotesk({ subsets: ["latin"], variable: "--font-space", display: "swap" });
const syne = Syne({ subsets: ["latin"], variable: "--font-syne", display: "swap" });

export const metadata: Metadata = {
  title: { default: "BLACKLINE", template: "%s · BLACKLINE" },
  description: "A curated marketplace of New York tattoo artists. Browse work by style and borough, then request an appointment.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${inter.variable} ${space.variable} ${syne.variable} h-full`}>
      <body className="min-h-full antialiased">
        <ConsentProvider>
          <DemoProvider>{children}</DemoProvider>
          <CookieConsent />
        </ConsentProvider>
      </body>
    </html>
  );
}
