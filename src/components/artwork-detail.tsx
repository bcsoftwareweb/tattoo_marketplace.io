"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useConsent } from "@/context/consent-context";
import { useDemo } from "@/context/demo-context";
import { openCookiePreferences } from "@/lib/consent";
import { readSavedArtwork, writeSavedArtwork } from "@/lib/preferences";
import { artworkById, relatedArtwork } from "@/lib/artwork";
import { RelativeTime } from "@/components/relative-time";
import { Button, DesignOwnershipBadge, frame, Modal, Photo } from "@/components/ui";

export function ArtworkDetail() {
  const params = useSearchParams();
  const router = useRouter();
  const { state, session, openThread } = useDemo();
  const { ready, consent } = useConsent();
  const artwork = artworkById(state, params.get("id") ?? "");
  const related = artwork ? relatedArtwork(state, artwork) : [];
  const [saved, setSaved] = useState(false);
  const [prompt, setPrompt] = useState("");

  useEffect(() => {
    if (!artwork || !ready) return;
    setSaved(readSavedArtwork(consent).includes(artwork.id));
  }, [artwork, ready, consent]);

  if (!artwork) {
    return (
      <div className={`${frame} py-20`}>
        <h1 className="font-display text-4xl">This piece is not in the gallery.</h1>
        <Link href="/" className="mt-6 inline-block text-sm">Back to discover</Link>
      </div>
    );
  }

  function requireAccount(message: string) {
    if (!session || session.role !== "customer") {
      setPrompt(message);
      return false;
    }
    return true;
  }

  function save() {
    if (!requireAccount("Save the tattoos that inspire you.")) return;
    if (!consent?.functional) {
      openCookiePreferences();
      return;
    }
    setSaved((current) => {
      const next = current ? readSavedArtwork(consent).filter((id) => id !== artwork!.id) : [artwork!.id, ...readSavedArtwork(consent).filter((id) => id !== artwork!.id)];
      writeSavedArtwork(next, consent);
      return !current;
    });
  }

  return (
    <article className={`${frame} py-8 md:py-12`}>
      <Link href="/" className="text-sm text-mist">Discover</Link>
      <div className="mt-6 grid items-start gap-10 lg:grid-cols-[1.3fr_0.7fr]">
        <div className="relative mx-auto w-fit">
          <Photo
            src={artwork.image}
            alt={artwork.title}
            loading="eager"
            className="mx-auto block aspect-[9/16] h-[calc(100svh-13rem)] w-auto max-w-full lg:h-[calc(100svh-11.5rem)]"
          />
          {artwork.ownershipVerified ? <span className="absolute left-2 top-2"><DesignOwnershipBadge artistName={artwork.artistName} /></span> : null}
        </div>
        <div>
          <p className="font-display text-xs uppercase tracking-[0.22em] text-mute">{artwork.styleName}</p>
          <h1 className="mt-3 font-express text-5xl leading-[0.9]">{artwork.title}</h1>
          <Link href={`/artists/${artwork.artistSlug}`} className="mt-6 flex items-center gap-3">
            <Photo src={artwork.artistPhoto} alt="" className="h-12 w-12" />
            <span>
              <span className="block text-sm">{artwork.artistName}</span>
              <span className="mt-1 block text-xs text-mute">{artwork.verified ? "Verified artist · " : ""}{artwork.neighborhood}, {artwork.borough}</span>
            </span>
          </Link>
          <p className="mt-6 text-sm leading-7 text-mist">{artwork.description}</p>
          <dl className="mt-6 grid grid-cols-2 gap-4 text-sm">
            <div><dt className="text-xs uppercase tracking-[0.16em] text-mute">Placement</dt><dd className="mt-1">{artwork.placement}</dd></div>
            <div><dt className="text-xs uppercase tracking-[0.16em] text-mute">Posted</dt><dd><RelativeTime dateTime={artwork.uploadedAt} className="mt-1 block" /></dd></div>
            <div><dt className="text-xs uppercase tracking-[0.16em] text-mute">Views</dt><dd className="mt-1">{artwork.views}</dd></div>
            <div><dt className="text-xs uppercase tracking-[0.16em] text-mute">Saves</dt><dd className="mt-1">{artwork.saves}</dd></div>
          </dl>
          <p className="mt-4 text-xs text-mute">{artwork.tags.join(" · ")}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button href={`/artists/${artwork.artistSlug}`} variant="inverse">View artist</Button>
            <Button type="button" variant="secondary" onClick={save}>{session?.role === "customer" && saved ? "Saved" : "Save"}</Button>
            <Button type="button" variant="ghost" onClick={() => {
              if (!requireAccount("Create an account to connect with this artist.")) return;
              const opened = openThread(artwork.artistId);
              if (opened.id) router.push(`/customer/messages?thread=${opened.id}`);
            }}>Contact artist</Button>
            <Button type="button" variant="ghost" onClick={() => {
              if (requireAccount("Ready to make it yours? Create an account to request an appointment.")) {
                router.push(`/artists/${artwork.artistSlug}/request`);
              }
            }}>Request appointment</Button>
          </div>
        </div>
      </div>
      {related.length ? (
        <section className="mt-16 border-t border-panel pt-10">
          <h2 className="font-display text-2xl">More like this</h2>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {related.map((item) => (
              <Link key={item.id} href={`/artwork/?id=${item.id}`}>
                <span className="relative block">
                  <Photo src={item.image} alt={item.title} className="aspect-[3/4] w-full" />
                  {item.ownershipVerified ? <span className="absolute left-2 top-2"><DesignOwnershipBadge artistName={item.artistName} /></span> : null}
                </span>
                <p className="mt-2 text-sm">{item.title}</p>
                <p className="mt-1 text-xs text-mute">{item.artistName}</p>
                <RelativeTime dateTime={item.uploadedAt} className="mt-1 block text-xs text-mute" />
              </Link>
            ))}
          </div>
        </section>
      ) : null}
      <Modal open={Boolean(prompt)} title="Create an account" onClose={() => setPrompt("")}>
        <p className="text-sm leading-6">{prompt}</p>
        <div className="mt-6 flex gap-3">
          <Button href={`/login?next=${encodeURIComponent(`/artwork/?id=${artwork.id}`)}`}>Join</Button>
          <Button href={`/login?next=${encodeURIComponent(`/artwork/?id=${artwork.id}`)}`} variant="secondary">Sign in</Button>
        </div>
      </Modal>
    </article>
  );
}
