"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AppointmentsAvailability } from "@/components/appointments-availability";
import { BookingCards, MoveAppointment } from "@/components/booking-ui";
import { ReviewComposer } from "@/components/reviews";
import { SocialFields, SocialLinkList } from "@/components/social-links";
import { socialsFor } from "@/lib/social";
import { MonthCalendar } from "@/components/calendar";
import { CommunityMediaInput, type CommunityMediaSelection } from "@/components/community-media-input";
import { FlashVideo } from "@/components/flash-video";
import { RelativeTime } from "@/components/relative-time";
import { useDemo } from "@/context/demo-context";
import { appointmentSlotsForDate, scheduleRules } from "@/lib/availability";
import { cancellationPolicyFor, cancellationSummary } from "@/lib/cancellation";
import { canReschedule } from "@/lib/booking";
import { BOROUGHS, PLACEMENTS, WEEKDAYS } from "@/lib/constants";
import { latestDesignOwnershipRequest } from "@/lib/design-ownership";
import { readImageFile } from "@/lib/files";
import { hashtagLabel, parseHashtags } from "@/lib/hashtags";
import { cn, formatDate, formatDateTime, formatDuration, money, weekdayName } from "@/lib/format";
import { useMobileBatch } from "@/components/mobile-list";
import { deleteCommunityVideo, saveCommunityVideo } from "@/lib/community-video";
import { isOpenBooking, portfolioFor, reviewsFor, servicesFor } from "@/lib/selectors";
import { adminStats, artistFinance } from "@/lib/selectors";
import { homeFor } from "@/lib/permissions";
import { verificationLabel } from "@/lib/status";
import type { Artist, BookingStatus, Category, Customer, Service, TattooShop, TattooStyle } from "@/lib/types";
import { Button, DesignOwnershipBadge, Empty, Field, PageHeader, Photo, Rating, SelectInput, SoldOutBadge, StatGrid, StatusPill, Tabs, TextInput, Area } from "@/components/ui";

function useSignedArtist() {
  const { state, session } = useDemo();
  return state.artists.find((artist) => artist.id === session?.userId) ?? null;
}

function useSignedCustomer() {
  const { state, session } = useDemo();
  return state.customers.find((customer) => customer.id === session?.userId) ?? null;
}

async function discardSavedFlash(videoId: string, toast: (message: string) => void) {
  try {
    await deleteCommunityVideo(videoId);
  } catch (reason) {
    toast(reason instanceof Error ? `An unused Flash could not be deleted: ${reason.message}` : "An unused Flash could not be deleted.");
  }
}

export function NotificationList() {
  const { state, session, readNotification, readAll } = useDemo();
  const items = state.notifications.filter((item) => item.userId === session?.userId);
  const page = useMobileBatch(items.map((item) => item.id).join("|"));
  if (!session) return null;
  return (
    <div className="grid gap-6">
      <PageHeader eyebrow="Inbox" title="Notifications" action={<Button type="button" variant="secondary" onClick={readAll}>Mark all read</Button>} />
      {items.length ? (
        <>
        <ul className="border border-line bg-white">
          {items.map((item, index) => (
            <li key={item.id} className={cn("border-b border-line last:border-b-0", page.itemClass(index))}>
              <Link href={item.href} onClick={() => readNotification(item.id)} className="block px-4 py-4 hover:bg-paper">
                <span className="flex items-center justify-between gap-3">
                  <span className="font-medium">{item.title}</span>
                  <span className="text-xs text-mute">{item.read ? "Read" : "New"}</span>
                </span>
                <span className="mt-1 block text-sm text-mute">{item.body}</span>
                <span className="mt-2 block text-xs text-mute">{formatDateTime(item.createdAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
        {page.more(items.length)}
        </>
      ) : <Empty title="No notifications" body="Booking updates and messages will collect here." />}
    </div>
  );
}

export function CustomerHome() {
  const router = useRouter();
  useEffect(() => {
    router.replace(homeFor("customer"));
  }, [router]);
  return null;
}

export function CustomerBookings() {
  const customer = useSignedCustomer();
  const { state } = useDemo();
  const [tab, setTab] = useState("upcoming");
  if (!customer) return null;
  const mine = state.bookings.filter((booking) => booking.customerId === customer.id);
  const groups: Record<string, typeof mine> = {
    upcoming: mine.filter((booking) => booking.status === "confirmed"),
    pending: mine.filter((booking) => isOpenBooking(booking.status)),
    completed: mine.filter((booking) => booking.status === "completed"),
    closed: mine.filter((booking) => ["cancelled", "declined", "disputed", "refunded"].includes(booking.status)),
  };
  return (
    <div className="grid gap-6">
      <PageHeader eyebrow="Customer" title="My bookings" description="Open a booking to move the time, accept a proposal, pay the deposit, or cancel." />
      <Tabs tabs={[{ id: "upcoming", label: "Upcoming" }, { id: "pending", label: "Pending" }, { id: "completed", label: "Completed" }, { id: "closed", label: "Closed" }]} value={tab} onChange={setTab} />
      <BookingCards key={tab} bookings={groups[tab] ?? []} role="customer" empty="Nothing in this tab." />
    </div>
  );
}

export function CustomerFavorites() {
  const customer = useSignedCustomer();
  const { state, favorite } = useDemo();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const savedIds = customer ? state.favorites[customer.id] ?? [] : [];
  const page = useMobileBatch(savedIds.join("|"));
  if (!customer) return null;
  const visitedIds = new Set(state.bookings.filter((booking) => booking.customerId === customer.id && booking.status === "completed").map((booking) => booking.artistId));
  const orderedIds = [...savedIds.filter((id) => visitedIds.has(id)), ...savedIds.filter((id) => !visitedIds.has(id))];
  const artists = orderedIds.map((id) => state.artists.find((artist) => artist.id === id)).filter((artist): artist is Artist => Boolean(artist));
  const selected = selectedId ? state.artists.find((artist) => artist.id === selectedId) ?? null : null;
  const selectedVisits = selected
    ? state.bookings.filter((booking) => booking.customerId === customer.id && booking.artistId === selected.id && booking.status === "completed")
    : [];

  if (selected && savedIds.includes(selected.id)) {
    return (
      <div className="grid gap-6">
        <div>
          <Button type="button" variant="secondary" onClick={() => setSelectedId(null)}>Back to saved artists</Button>
        </div>
        <PageHeader eyebrow="Saved artists" title={selected.name} description={`${selected.neighborhood}. Write about a sitting, including one from before you joined.`} />
        {selectedVisits.length ? selectedVisits.map((booking) => (
          <div key={booking.id} className="border border-line bg-white p-4">
            <p className="mb-4 text-sm text-mute">{booking.serviceName} · {formatDate(booking.appointmentDate)}</p>
            <ReviewComposer bookingId={booking.id} />
          </div>
        )) : (
          <div className="grid gap-4">
            <p className="text-sm text-mute">Write about a sitting with {selected.name}, including one from before you joined.</p>
            <div><Button href={`/artists/${selected.slug}/review`}>Review {selected.name}</Button></div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      <PageHeader eyebrow="Customer" title="Saved artists" description="Choose a saved artist to write a review." />
      {artists.length ? (
        <>
        <ul className="grid gap-3">
          {artists.map((artist, index) => (
              <li key={artist.id} className={cn("flex items-center justify-between gap-3 border border-line bg-white p-3", page.itemClass(index))}>
                <button type="button" className="flex min-w-0 items-center gap-3 text-left" onClick={() => setSelectedId(artist.id)}>
                  <Photo src={artist.photo} alt="" className="h-16 w-14" />
                  <span><span className="block font-medium">{artist.name}</span><span className="text-sm text-mute">{artist.neighborhood}</span></span>
                </button>
                <div className="flex shrink-0 flex-wrap justify-end gap-2">
                  <Button href={`/artists/${artist.slug}/review`}>Review</Button>
                  <Button type="button" variant="secondary" onClick={() => favorite(artist.id)}>Remove</Button>
                </div>
              </li>
          ))}
        </ul>
        {page.more(artists.length)}
        </>
      ) : <Empty title="No saved artists" body="Save an artist from their profile. After a completed sitting, that artist can be reviewed from this list." action={<Button href="/artists">Browse artists</Button>} />}
    </div>
  );
}

export function CustomerPosts() {
  const customer = useSignedCustomer();
  const { state, publishPost, removePost, toast } = useDemo();
  const [media, setMedia] = useState<CommunityMediaSelection>({ image: "", video: null });
  const [caption, setCaption] = useState("");
  const [placement, setPlacement] = useState("");
  const [artistName, setArtistName] = useState("");
  const [hashtags, setHashtags] = useState("");
  const [error, setError] = useState("");
  if (!customer) return null;

  const mine = (Array.isArray(state.posts) ? state.posts : []).filter((post) => post.customerId === customer.id && post.status === "published");

  async function publish(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    let videoId: string | undefined;
    try {
      if (media.video) videoId = await saveCommunityVideo(media.video);
      const hashtagValues = hashtags
        .split(/[\s,]+/)
        .map((tag) => tag.trim())
        .filter(Boolean);
      const result = publishPost({
        image: media.image,
        mediaType: media.video ? "video" : "image",
        videoId,
        caption,
        placement,
        hashtags: [...hashtagValues, ...parseHashtags(caption)],
        artistName,
        taggedArtistIds: [],
      });
      if (result.error) {
        setError(result.error);
        if (videoId) await discardSavedFlash(videoId, toast);
        return;
      }
      setMedia({ image: "", video: null });
      setCaption("");
      setPlacement("");
      setArtistName("");
      setHashtags("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not publish this Flash.");
      if (videoId) await discardSavedFlash(videoId, toast);
    }
  }

  return (
    <div className="grid gap-8">
      <PageHeader eyebrow="Customer" title="Tattoo posts" description="Share a finished piece, healed work, or work in progress." />
      <form className="grid max-w-2xl gap-4 border border-line bg-white p-5" onSubmit={publish}>
        <Field label="Photo or Flash">
          <CommunityMediaInput value={media} onChange={setMedia} />
        </Field>
        <Field label="Caption" hint="Describe the piece. Hashtags in the caption are added automatically.">
          <Area value={caption} onChange={(event) => setCaption(event.target.value)} placeholder="Healed #fineline work by Nova Reyes…" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Placement">
            <SelectInput value={placement} onChange={(event) => setPlacement(event.target.value)}>
              <option value="">Choose placement</option>
              {PLACEMENTS.map((item) => <option key={item}>{item}</option>)}
            </SelectInput>
          </Field>
          <Field label="Artist credit">
            <TextInput value={artistName} onChange={(event) => setArtistName(event.target.value)} placeholder="Nova Reyes" />
          </Field>
        </div>
        <Field label="Hashtags" hint="Separate hashtags with spaces or commas.">
          <TextInput value={hashtags} onChange={(event) => setHashtags(event.target.value)} placeholder="#healed #nyctattoo #fineline" />
        </Field>
        {error ? <p role="alert" className="text-sm">{error}</p> : null}
        <Button type="submit" className="justify-self-start">{media.video ? "Publish Flash" : "Publish post"}</Button>
      </form>

      <section>
        <h2 className="mb-4 font-display text-2xl">My posts</h2>
        {mine.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {mine.map((post) => {
              const artist = post.artistId ? state.artists.find((item) => item.id === post.artistId) : null;
              return (
                <article key={post.id} className="border border-line bg-white">
                  {post.mediaType === "video" && post.videoId ? (
                    <FlashVideo videoId={post.videoId} caption={post.caption} className="aspect-[4/5] w-full bg-black object-contain" />
                  ) : (
                    <Photo src={post.image} alt={post.caption} className="aspect-[4/5] w-full object-cover" />
                  )}
                  <div className="grid gap-3 p-4">
                    <p className="text-sm leading-6">{post.caption}</p>
                    {artist ? <p className="text-xs text-mute">Artist: {artist.name}</p> : null}
                    {post.hashtags.length ? (
                      <div className="flex flex-wrap gap-2">
                        {post.hashtags.map((tag) => <span key={tag} className="text-xs text-mute">{hashtagLabel(tag)}</span>)}
                      </div>
                    ) : null}
                    <RelativeTime dateTime={post.createdAt} className="text-xs text-mute" />
                    <Button type="button" variant="secondary" onClick={() => removePost(post.id)}>Remove</Button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : <Empty title="No posts yet" body="Your tattoo posts will appear here." />}
      </section>
    </div>
  );
}

export function CustomerProfile() {
  const customer = useSignedCustomer();
  const { saveCustomer, logout, resetDemo, toast } = useDemo();
  const [form, setForm] = useState<Customer | null>(customer);
  useEffect(() => setForm(customer), [customer]);
  if (!form || !customer) return null;
  return (
    <form className="grid max-w-2xl gap-4" onSubmit={(event) => { event.preventDefault(); saveCustomer(form); }}>
      <PageHeader eyebrow="Customer" title="Profile and settings" description={customer.email} />
      <Photo src={form.photo} alt="" className="h-28 w-28" />
      <label className="text-sm">Replace photo<input className="mt-2 block text-sm" type="file" accept="image/*" onChange={async (event) => {
        const file = event.target.files?.[0];
        if (!file) return;
        try { setForm({ ...form, photo: await readImageFile(file, 640) }); }
        catch (reason) { toast(reason instanceof Error ? reason.message : "Could not read that image."); }
      }} /></label>
      <Field label="Name"><TextInput value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field>
      <Field label="Phone"><TextInput value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></Field>
      <Field label="Borough"><SelectInput value={form.borough} onChange={(event) => setForm({ ...form, borough: event.target.value })}>{BOROUGHS.map((item) => <option key={item}>{item}</option>)}</SelectInput></Field>
      <Field label="Neighborhood"><TextInput value={form.neighborhood} onChange={(event) => setForm({ ...form, neighborhood: event.target.value })} /></Field>
      <Field label="About"><Area value={form.bio} onChange={(event) => setForm({ ...form, bio: event.target.value })} /></Field>
      <SocialFields value={socialsFor(form.socials)} onChange={(socials) => setForm({ ...form, socials })} />
      <p className="text-xs text-mute">Email cannot be changed here so sign-in keeps working.</p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit">Save</Button>
        <Button type="button" variant="secondary" onClick={resetDemo}>Reset demo data</Button>
        <Button type="button" variant="ghost" onClick={logout}>Log out</Button>
      </div>
    </form>
  );
}

export function ArtistPosts() {
  const artist = useSignedArtist();
  const { state, publishPost, removePost, toast } = useDemo();
  const [media, setMedia] = useState<CommunityMediaSelection>({ image: "", video: null });
  const [caption, setCaption] = useState("");
  const [placement, setPlacement] = useState("");
  const [hashtags, setHashtags] = useState("");
  const [taggedArtistIds, setTaggedArtistIds] = useState<string[]>([]);
  const [error, setError] = useState("");
  if (!artist) return null;

  const mine = (Array.isArray(state.posts) ? state.posts : []).filter((post) =>
    post.status === "published"
    && (
      (post.authorRole === "artist" && post.authorId === artist.id)
      || (!post.authorRole && post.artistId === artist.id)
    ),
  );
  const collaborators = state.artists.filter((item) =>
    item.id !== artist.id && item.verificationStatus === "approved",
  );

  async function publish(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    let videoId: string | undefined;
    try {
      if (media.video) videoId = await saveCommunityVideo(media.video);
      const result = publishPost({
        image: media.image,
        mediaType: media.video ? "video" : "image",
        videoId,
        caption,
        placement,
        artistName: "",
        hashtags: [
          ...hashtags.split(/[\s,]+/).map((tag) => tag.trim()).filter(Boolean),
          ...parseHashtags(caption),
        ],
        taggedArtistIds,
      });
      if (result.error) {
        setError(result.error);
        if (videoId) await discardSavedFlash(videoId, toast);
        return;
      }
      setMedia({ image: "", video: null });
      setCaption("");
      setPlacement("");
      setHashtags("");
      setTaggedArtistIds([]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not publish this Flash.");
      if (videoId) await discardSavedFlash(videoId, toast);
    }
  }

  function toggleArtist(id: string) {
    setTaggedArtistIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  return (
    <div className="grid gap-8">
      <PageHeader eyebrow="Artist" title="Community posts" description="This feed is mainly for customer tattoos. Share collaborations or occasional community updates here; add your tattoo work to your Discover portfolio gallery." />
      <form className="grid max-w-3xl gap-4 border border-line bg-white p-5" onSubmit={publish}>
        <Field label="Photo or Flash">
          <CommunityMediaInput value={media} onChange={setMedia} />
        </Field>
        <Field label="Caption" hint="Tag artists below to give collaborators public credit.">
          <Area value={caption} onChange={(event) => setCaption(event.target.value)} placeholder="Collaboration with @artistname…" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Placement (optional)">
            <SelectInput value={placement} onChange={(event) => setPlacement(event.target.value)}>
              <option value="">Choose placement</option>
              {PLACEMENTS.map((item) => <option key={item}>{item}</option>)}
            </SelectInput>
          </Field>
          <Field label="Hashtags" hint="Separate hashtags with spaces or commas.">
            <TextInput value={hashtags} onChange={(event) => setHashtags(event.target.value)} placeholder="#collaboration #healed #fineline" />
          </Field>
        </div>
        <fieldset>
          <legend className="text-sm font-medium">Tag collaborating artists</legend>
          <div className="mt-2 grid max-h-56 gap-2 overflow-y-auto border border-line p-3 sm:grid-cols-2">
            {collaborators.map((item) => (
              <label key={item.id} className="flex items-center gap-3 text-sm">
                <input type="checkbox" checked={taggedArtistIds.includes(item.id)} onChange={() => toggleArtist(item.id)} />
                <Photo src={item.photo} alt="" className="h-10 w-10 rounded-full" />
                <span>{item.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {taggedArtistIds.length ? (
          <div className="flex flex-wrap gap-2">
            {taggedArtistIds.map((id) => {
              const tagged = state.artists.find((item) => item.id === id);
              return tagged ? (
                <button key={id} type="button" className="border border-line px-2 py-1 text-xs" onClick={() => toggleArtist(id)}>
                  @{tagged.name} ×
                </button>
              ) : null;
            })}
          </div>
        ) : null}
        {error ? <p role="alert" className="text-sm">{error}</p> : null}
        <Button type="submit" className="justify-self-start">{media.video ? "Publish Flash" : "Publish post"}</Button>
      </form>

      <section>
        <h2 className="mb-4 font-display text-2xl">My community posts</h2>
        {mine.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {mine.map((post) => (
              <article key={post.id} className="border border-line bg-white">
                {post.mediaType === "video" && post.videoId ? (
                  <FlashVideo videoId={post.videoId} caption={post.caption} className="aspect-[4/5] w-full bg-black object-contain" />
                ) : (
                  <Photo src={post.image} alt={post.caption} className="aspect-[4/5] w-full object-cover" />
                )}
                <div className="grid gap-3 p-4">
                  <p className="text-sm leading-6">{post.caption}</p>
                  {post.taggedArtistIds?.length ? (
                    <p className="text-xs text-mute">
                      With {post.taggedArtistIds.map((id) => state.artists.find((item) => item.id === id)?.name).filter(Boolean).join(", ")}
                    </p>
                  ) : null}
                  {post.hashtags.length ? (
                    <div className="flex flex-wrap gap-2">
                      {post.hashtags.map((tag) => <span key={tag} className="text-xs text-mute">{hashtagLabel(tag)}</span>)}
                    </div>
                  ) : null}
                  <RelativeTime dateTime={post.createdAt} className="text-xs text-mute" />
                  <Button type="button" variant="secondary" onClick={() => removePost(post.id)}>Remove</Button>
                </div>
              </article>
            ))}
          </div>
        ) : <Empty title="No artist posts yet" body="Share a piece or collaboration with the community." />}
      </section>
    </div>
  );
}

export function ShopPosts() {
  const { state, session, publishPost, removePost, toast } = useDemo();
  const shop = (Array.isArray(state.shops) ? state.shops : []).find((item) => item.id === session?.userId) ?? null;
  const [media, setMedia] = useState<CommunityMediaSelection>({ image: "", video: null });
  const [caption, setCaption] = useState("");
  const [hashtags, setHashtags] = useState("");
  const [taggedArtistIds, setTaggedArtistIds] = useState<string[]>([]);
  const [error, setError] = useState("");
  if (!shop) return null;

  const mine = (Array.isArray(state.posts) ? state.posts : []).filter((post) =>
    post.status === "published" && post.authorRole === "shop" && post.authorId === shop.id,
  );
  const associated = new Set(state.artists.filter((artist) => (artist.shopIds ?? []).includes(shop.id)).map((artist) => artist.id));
  const collaborators = state.artists
    .filter((artist) => artist.verificationStatus === "approved")
    .sort((a, b) => Number(associated.has(b.id)) - Number(associated.has(a.id)));

  async function publish(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    let videoId: string | undefined;
    try {
      if (media.video) videoId = await saveCommunityVideo(media.video);
      const result = publishPost({
        image: media.image,
        mediaType: media.video ? "video" : "image",
        videoId,
        caption,
        placement: "",
        artistName: "",
        hashtags: [
          ...hashtags.split(/[\s,]+/).map((tag) => tag.trim()).filter(Boolean),
          ...parseHashtags(caption),
        ],
        taggedArtistIds,
      });
      if (result.error) {
        setError(result.error);
        if (videoId) await discardSavedFlash(videoId, toast);
        return;
      }
      setMedia({ image: "", video: null });
      setCaption("");
      setHashtags("");
      setTaggedArtistIds([]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not publish this Flash.");
      if (videoId) await discardSavedFlash(videoId, toast);
    }
  }

  function toggleArtist(id: string) {
    setTaggedArtistIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  return (
    <div className="grid gap-8">
      <PageHeader eyebrow="Tattoo shop" title="Community posts" description="Share photos and short Flashes to promote the studio, the artists, and what is happening in the shop." />
      <form className="grid max-w-3xl gap-4 border border-line bg-white p-5" onSubmit={publish}>
        <Field label="Photo or Flash">
          <CommunityMediaInput value={media} onChange={setMedia} />
        </Field>
        <Field label="Caption" hint="Tell people what is happening at the studio. Hashtags in the caption are added automatically.">
          <Area value={caption} onChange={(event) => setCaption(event.target.value)} placeholder="Guest artist this week, open studio night, or a look at the room…" />
        </Field>
        <Field label="Hashtags" hint="Separate hashtags with spaces or commas.">
          <TextInput value={hashtags} onChange={(event) => setHashtags(event.target.value)} placeholder="#studio #guestartist #walkins" />
        </Field>
        <fieldset>
          <legend className="text-sm font-medium">Tag artists</legend>
          <p className="mt-1 text-xs text-mute">Credit the artists in the photo or Flash. Artists at this shop are listed first.</p>
          <div className="mt-2 grid max-h-56 gap-2 overflow-y-auto border border-line p-3 sm:grid-cols-2">
            {collaborators.map((item) => (
              <label key={item.id} className="flex items-center gap-3 text-sm">
                <input type="checkbox" checked={taggedArtistIds.includes(item.id)} onChange={() => toggleArtist(item.id)} />
                <Photo src={item.photo} alt="" className="h-10 w-10 rounded-full" />
                <span>{item.name}{associated.has(item.id) ? " · here" : ""}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {taggedArtistIds.length ? (
          <div className="flex flex-wrap gap-2">
            {taggedArtistIds.map((id) => {
              const tagged = state.artists.find((item) => item.id === id);
              return tagged ? (
                <button key={id} type="button" className="border border-line px-2 py-1 text-xs" onClick={() => toggleArtist(id)}>
                  @{tagged.name} ×
                </button>
              ) : null;
            })}
          </div>
        ) : null}
        {error ? <p role="alert" className="text-sm">{error}</p> : null}
        <Button type="submit" className="justify-self-start">{media.video ? "Publish Flash" : "Publish post"}</Button>
      </form>

      <section>
        <h2 className="mb-4 font-display text-2xl">Studio posts</h2>
        {mine.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {mine.map((post) => (
              <article key={post.id} className="border border-line bg-white">
                {post.mediaType === "video" && post.videoId ? (
                  <FlashVideo videoId={post.videoId} caption={post.caption} className="aspect-[4/5] w-full bg-black object-contain" />
                ) : (
                  <Photo src={post.image} alt={post.caption} className="aspect-[4/5] w-full object-cover" />
                )}
                <div className="grid gap-3 p-4">
                  <p className="text-sm leading-6">{post.caption}</p>
                  {post.taggedArtistIds?.length ? (
                    <p className="text-xs text-mute">
                      With {post.taggedArtistIds.map((id) => state.artists.find((item) => item.id === id)?.name).filter(Boolean).join(", ")}
                    </p>
                  ) : null}
                  {post.hashtags.length ? (
                    <div className="flex flex-wrap gap-2">
                      {post.hashtags.map((tag) => <span key={tag} className="text-xs text-mute">{hashtagLabel(tag)}</span>)}
                    </div>
                  ) : null}
                  <RelativeTime dateTime={post.createdAt} className="text-xs text-mute" />
                  <Button type="button" variant="secondary" onClick={() => removePost(post.id)}>Remove</Button>
                </div>
              </article>
            ))}
          </div>
        ) : <Empty title="No studio posts yet" body="Share a photo or a short Flash from the shop." />}
      </section>
    </div>
  );
}

export function ArtistOverview() {
  const artist = useSignedArtist();
  const { state } = useDemo();
  if (!artist) return null;
  const bookings = state.bookings.filter((booking) => booking.artistId === artist.id);
  const finance = artistFinance(state, artist.id);
  const threads = state.conversations.filter((item) => item.artistId === artist.id).slice(0, 3);
  const activity = state.activity.filter((item) => item.userId === artist.id).slice(0, 4);
  const reviews = reviewsFor(state, artist.id);
  return (
    <div className="grid gap-8">
      {artist.verificationStatus !== "approved" ? <p className="border border-line bg-white px-4 py-3 text-sm">Public status: {verificationLabel(artist.verificationStatus)}. {artist.verificationNote}</p> : null}
      <PageHeader eyebrow="Artist" title={artist.studioName} description="Bookings, earnings, and the conversations waiting on you." />
      <StatGrid items={[
        { label: "Total bookings", value: String(bookings.length) },
        { label: "Upcoming", value: String(bookings.filter((item) => item.status === "confirmed").length) },
        { label: "Open requests", value: String(bookings.filter((item) => isOpenBooking(item.status)).length) },
        { label: "Completed", value: String(bookings.filter((item) => item.status === "completed").length) },
        { label: "November net", value: money(finance.monthNet), note: "November 2026." },
      ]} />
      <section>
        <h2 className="mb-3 font-display text-2xl">Needs a response</h2>
        <BookingCards bookings={bookings.filter((item) => item.status === "pending")} role="artist" empty="No new requests." />
      </section>
      <section className="grid gap-6 lg:grid-cols-2">
        <div>
          <h2 className="mb-3 font-display text-2xl">Recent conversations</h2>
          <ul className="border border-line bg-white">
            {threads.map((thread) => {
              const customer = state.customers.find((item) => item.id === thread.customerId);
              return <li key={thread.id} className="border-b border-line px-4 py-3 text-sm last:border-b-0"><Link href={`/artist/messages?thread=${thread.id}`}><span className="font-medium">{customer?.name}</span><span className="mt-1 block text-mute">{thread.messages.at(-1)?.body}</span></Link></li>;
            })}
          </ul>
        </div>
        <div>
          <h2 className="mb-3 font-display text-2xl">Activity</h2>
          <ul className="text-sm text-mute">{activity.map((item) => <li key={item.id} className="border-b border-line py-2">{item.text}</li>)}</ul>
        </div>
      </section>
      <section>
        <h2 className="mb-3 font-display text-2xl">Reviews</h2>
        <p className="mb-4 text-sm text-mute">{artist.rating.toFixed(1)} from {artist.reviewCount} published {artist.reviewCount === 1 ? "review" : "reviews"}. Customers can rate you after a completed sitting.</p>
        {reviews.length ? (
          <ul className="grid gap-3">
            {reviews.slice(0, 4).map((review) => {
              const customer = state.customers.find((item) => item.id === review.customerId);
              return (
                <li key={review.id} className="border border-line bg-white p-4">
                  <Rating value={review.rating} />
                  <p className="mt-2 font-medium">{review.title}</p>
                  <p className="mt-1 text-sm leading-6 text-mute">{review.body}</p>
                  <p className="mt-2 text-xs text-mute">{customer?.name} · {formatDate(review.createdAt)}</p>
                </li>
              );
            })}
          </ul>
        ) : <p className="text-sm text-mute">No published reviews yet.</p>}
      </section>
    </div>
  );
}

export function ArtistProfileEditor() {
  const artist = useSignedArtist();
  const { state, updateArtist, toast } = useDemo();
  const [form, setForm] = useState<Artist | null>(artist);
  const [specialty, setSpecialty] = useState("");
  useEffect(() => setForm(artist), [artist]);
  if (!form) return null;
  return (
    <div className="grid max-w-3xl gap-10">
    <form className="grid gap-4" onSubmit={(event) => { event.preventDefault(); updateArtist(form); }}>
      <PageHeader eyebrow="Artist" title="Profile" description="Changes show on your public page." />
      <Photo src={form.photo} alt="" className="h-32 w-28" />
      <label className="text-sm">Profile photo<input className="mt-2 block" type="file" accept="image/*" onChange={async (event) => {
        const file = event.target.files?.[0];
        if (!file) return;
        try { setForm({ ...form, photo: await readImageFile(file, 800) }); } catch (reason) { toast(reason instanceof Error ? reason.message : "Could not read that image."); }
      }} /></label>
      <Field label="Name"><TextInput value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field>
      <Field label="Biography"><Area value={form.bio} onChange={(event) => setForm({ ...form, bio: event.target.value })} /></Field>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Borough"><SelectInput value={form.borough} onChange={(event) => setForm({ ...form, borough: event.target.value })}>{BOROUGHS.map((item) => <option key={item}>{item}</option>)}</SelectInput></Field>
        <Field label="Neighborhood"><TextInput value={form.neighborhood} onChange={(event) => setForm({ ...form, neighborhood: event.target.value })} /></Field>
        <Field label="Studio"><TextInput value={form.studioName} onChange={(event) => setForm({ ...form, studioName: event.target.value })} /></Field>
        <Field label="Phone"><TextInput value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></Field>
      </div>
      <Field label="Studio address"><TextInput value={form.studioAddress} onChange={(event) => setForm({ ...form, studioAddress: event.target.value })} /></Field>
      <SocialFields value={socialsFor(form.socials, form.instagram)} onChange={(socials) => setForm({ ...form, socials, instagram: socials.instagram })} />
      <Field label="Years of experience"><TextInput inputMode="numeric" value={form.yearsExperience} onChange={(event) => setForm({ ...form, yearsExperience: Number(event.target.value) })} /></Field>
      <fieldset>
        <legend className="text-sm font-medium">Styles</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {state.styles.map((style) => (
            <label key={style.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.styleIds.includes(style.id)} onChange={() => setForm({ ...form, styleIds: form.styleIds.includes(style.id) ? form.styleIds.filter((id) => id !== style.id) : [...form.styleIds, style.id] })} />
              {style.name}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-sm font-medium">Associated tattoo shops</legend>
        <p className="mt-1 text-xs text-mute">Independent artists can keep one or more shop associations. Remove a shop if you no longer work there.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {(Array.isArray(state.shops) ? state.shops : []).filter((shop) => shop.status === "active").map((shop) => (
            <label key={shop.id} className="flex items-start gap-2 border border-line p-3 text-sm">
              <input
                type="checkbox"
                checked={(form.shopIds ?? []).includes(shop.id)}
                onChange={() => setForm({
                  ...form,
                  shopIds: (form.shopIds ?? []).includes(shop.id)
                    ? (form.shopIds ?? []).filter((id) => id !== shop.id)
                    : [...(form.shopIds ?? []), shop.id],
                })}
              />
              <span>
                <span className="block font-medium">{shop.name}</span>
                <span className="block text-xs text-mute">{shop.neighborhood}, {shop.borough}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Add a specialty">
        <div className="flex gap-2">
          <TextInput value={specialty} onChange={(event) => setSpecialty(event.target.value)} />
          <Button type="button" variant="secondary" onClick={() => { if (!specialty.trim()) return; setForm({ ...form, specialties: [...form.specialties, specialty.trim()] }); setSpecialty(""); }}>Add</Button>
        </div>
      </Field>
      <ul className="flex flex-wrap gap-2">{form.specialties.map((item) => <li key={item}><button type="button" className="border border-line px-2 py-1 text-sm" onClick={() => setForm({ ...form, specialties: form.specialties.filter((entry) => entry !== item) })}>{item} ×</button></li>)}</ul>
      <Button type="submit">Save profile</Button>
    </form>
    <CancellationRules />
    </div>
  );
}

function CancellationRules() {
  const artist = useSignedArtist();
  const { saveCancellation } = useDemo();
  const saved = cancellationPolicyFor(artist?.cancellation);
  const [noticeHours, setNoticeHours] = useState<"24" | "48">(String(saved.noticeHours) as "24" | "48");
  const [lateRule, setLateRule] = useState(saved.lateRule);
  const [keepPercent, setKeepPercent] = useState(String(saved.keepPercent));
  const [guidelines, setGuidelines] = useState(saved.guidelines);
  useEffect(() => {
    const next = cancellationPolicyFor(artist?.cancellation);
    setNoticeHours(String(next.noticeHours) as "24" | "48");
    setLateRule(next.lateRule);
    setKeepPercent(String(next.keepPercent));
    setGuidelines(next.guidelines);
  }, [artist]);
  if (!artist) return null;
  const draft = cancellationPolicyFor({
    noticeHours: noticeHours === "24" ? 24 : 48,
    lateRule,
    keepPercent: Number(keepPercent),
    guidelines,
  });
  return (
    <form className="grid gap-4 border border-line bg-white p-5" onSubmit={(event) => {
      event.preventDefault();
      saveCancellation({
        noticeHours: noticeHours === "24" ? 24 : 48,
        lateRule,
        keepPercent: Number(keepPercent),
        guidelines,
      });
    }}>
      <div>
        <h2 className="font-display text-2xl">Cancellation rules</h2>
        <p className="mt-2 text-sm text-mute">Customers need 24 or 48 hours of notice. Enough notice refunds the deposit. You decide what happens when they cancel later.</p>
      </div>
      <Field label="Notice">
        <SelectInput value={noticeHours} onChange={(event) => setNoticeHours(event.target.value === "24" ? "24" : "48")}>
          <option value="24">24 hours</option>
          <option value="48">48 hours</option>
        </SelectInput>
      </Field>
      <Field label="Late cancellation">
        <SelectInput value={lateRule} onChange={(event) => setLateRule(event.target.value === "keep_percent" || event.target.value === "full_refund" ? event.target.value : "keep_deposit")}>
          <option value="keep_deposit">Keep the full deposit</option>
          <option value="keep_percent">Keep a percentage of the deposit</option>
          <option value="full_refund">Refund the full deposit</option>
        </SelectInput>
      </Field>
      {lateRule === "keep_percent" ? (
        <Field label="Percentage kept">
          <TextInput inputMode="numeric" min={1} max={99} value={keepPercent} onChange={(event) => setKeepPercent(event.target.value)} />
        </Field>
      ) : null}
      <Field label="Guidelines">
        <Area value={guidelines} onChange={(event) => setGuidelines(event.target.value)} />
      </Field>
      <p className="text-sm text-mute">{cancellationSummary(draft)}</p>
      <Button type="submit">Save cancellation rules</Button>
    </form>
  );
}

export function ArtistPortfolio() {
  const artist = useSignedArtist();
  const { state, addPortfolioItem, editPortfolio, removePortfolio, submitDesignOwnershipClaim, toast } = useDemo();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState(state.categories[0]?.name ?? "");
  const [styleId, setStyleId] = useState(artist?.styleIds[0] ?? state.styles[0]?.id ?? "");
  const [image, setImage] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editDescription, setEditDescription] = useState("");
  const [claimingItemId, setClaimingItemId] = useState<string | null>(null);
  const [claimStatement, setClaimStatement] = useState("");
  const [claimEvidenceUrl, setClaimEvidenceUrl] = useState("");
  const [claimAttested, setClaimAttested] = useState(false);
  const [sheet, setSheet] = useState<"work" | "flash">("work");
  const [price, setPrice] = useState("");
  if (!artist) return null;
  const items = portfolioFor(state, artist.id).filter((item) => (sheet === "flash" ? item.kind === "flash" : item.kind !== "flash"));
  const flashCategory = state.categories.find((item) => item.name === "Traditional flash")?.name ?? state.categories[0]?.name ?? "";
  return (
    <div className="grid gap-6">
      <PageHeader eyebrow="Artist" title="Portfolio" description="Work is healed and custom tattooing. Flash is a design you offer as drawn, with its own price. Mark a design sold out to retire it." />
      <Tabs
        tabs={[{ id: "work", label: "Work" }, { id: "flash", label: "Flash" }]}
        value={sheet}
        onChange={(id) => {
          const next = id === "flash" ? "flash" : "work";
          setSheet(next);
          setTitle("");
          setDescription("");
          setImage("");
          setPrice("");
          if (next === "flash") setCategory(flashCategory);
        }}
      />
      <form key={sheet} className="grid gap-3 border border-line bg-white p-4 md:grid-cols-2" onSubmit={(event) => {
        event.preventDefault();
        const error = addPortfolioItem(sheet === "flash"
          ? { title, description, category, styleId, image, kind: "flash", price: Number(price), available: true }
          : { title, description, category, styleId, image, kind: "work" });
        if (!error) { setTitle(""); setDescription(""); setImage(""); setPrice(""); }
      }}>
        <Field label="Title"><TextInput value={title} onChange={(event) => setTitle(event.target.value)} required /></Field>
        <Field label="Category"><SelectInput value={category} onChange={(event) => setCategory(event.target.value)}>{state.categories.map((item) => <option key={item.id}>{item.name}</option>)}</SelectInput></Field>
        <Field label="Style"><SelectInput value={styleId} onChange={(event) => setStyleId(event.target.value)}>{state.styles.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</SelectInput></Field>
        {sheet === "flash" ? <Field label="Price"><TextInput type="number" min={20} max={5000} step={1} value={price} onChange={(event) => setPrice(event.target.value)} required /></Field> : null}
        <label className="text-sm">Image<input key={sheet} className="mt-2 block" type="file" accept="image/*" required={!image} onChange={async (event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          try { setImage(await readImageFile(file, 900)); } catch (reason) { toast(reason instanceof Error ? reason.message : "Could not read that image."); }
        }} /></label>
        <div className="md:col-span-2"><Field label="Description"><Area value={description} onChange={(event) => setDescription(event.target.value)} required /></Field></div>
        {image ? <Photo src={image} alt="Preview" className="h-32 w-24" /> : null}
        <div className="md:col-span-2"><Button type="submit">{sheet === "flash" ? "Add flash" : "Add piece"}</Button></div>
      </form>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => {
          const claim = latestDesignOwnershipRequest(state, item.id);
          const canRequestOwnership = !claim || claim.status === "rejected";
          return (
          <article key={item.id} className="border border-line bg-white">
            <div className="relative overflow-hidden">
              <Photo src={item.image} alt={item.title} className={`aspect-[4/5] w-full ${item.kind === "flash" && item.available === false ? "opacity-60" : ""}`} />
              {claim?.status === "approved" ? <span className="absolute left-2 top-2 z-20"><DesignOwnershipBadge artistName={artist.name} /></span> : null}
              {item.kind === "flash" && item.available === false ? <SoldOutBadge /> : null}
            </div>
            <div className="p-3">
              <h2 className="font-medium">{item.title}</h2>
              <p className="mt-1 text-xs text-mute">{item.category}{item.kind === "flash" ? ` · ${money(item.price ?? 0)}${item.available === false ? " · Retired" : ""}` : ""}</p>
              {claim?.status === "pending" ? <p className="mt-2 text-xs uppercase tracking-wide text-mute">Ownership claim pending admin review</p> : null}
              {claim?.status === "rejected" ? (
                <p className="mt-2 text-sm text-mute">Claim not approved{claim.reviewerNote ? `: ${claim.reviewerNote}` : "."}</p>
              ) : null}
              {editing === item.id ? (
                <div className="mt-2 grid gap-2">
                  <Area value={editDescription} onChange={(event) => setEditDescription(event.target.value)} />
                  <Button type="button" onClick={() => { editPortfolio(item.id, { description: editDescription }); setEditing(null); }}>Save description</Button>
                </div>
              ) : <p className="mt-2 text-sm text-mute">{item.description}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button type="button" variant="secondary" onClick={() => { setEditing(item.id); setEditDescription(item.description); }}>Edit</Button>
                {item.kind === "flash" ? <Button type="button" variant="secondary" onClick={() => editPortfolio(item.id, { available: item.available === false })}>{item.available === false ? "Offer again" : "Mark sold out"}</Button> : null}
                <Button type="button" variant="ghost" onClick={() => removePortfolio(item.id)}>Delete</Button>
              </div>
              {canRequestOwnership ? (
                <div className="mt-4 border-t border-line pt-4">
                  {claimingItemId === item.id ? (
                    <form className="grid gap-3" onSubmit={(event) => {
                      event.preventDefault();
                      const error = submitDesignOwnershipClaim(item.id, {
                        statement: claimStatement,
                        evidenceUrl: claimEvidenceUrl,
                        attested: claimAttested,
                      });
                      if (!error) {
                        setClaimingItemId(null);
                        setClaimStatement("");
                        setClaimEvidenceUrl("");
                        setClaimAttested(false);
                      }
                    }}>
                      <p className="text-sm font-medium">Request design ownership verification</p>
                      <Field label="Creator statement" hint="Explain when and how you created and first published this design.">
                        <Area value={claimStatement} onChange={(event) => setClaimStatement(event.target.value)} minLength={40} maxLength={1000} required />
                      </Field>
                      <Field label="Earliest public post or supporting evidence link (optional)">
                        <TextInput type="url" value={claimEvidenceUrl} onChange={(event) => setClaimEvidenceUrl(event.target.value)} placeholder="https://" />
                      </Field>
                      <label className="flex items-start gap-2 text-xs leading-5 text-mute">
                        <input type="checkbox" className="mt-1" checked={claimAttested} onChange={(event) => setClaimAttested(event.target.checked)} required />
                        <span>I created this original design and understand the team will review my claim before any ownership badge appears.</span>
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <Button type="submit">Send for review</Button>
                        <Button type="button" variant="ghost" onClick={() => setClaimingItemId(null)}>Cancel</Button>
                      </div>
                    </form>
                  ) : (
                    <Button type="button" variant="secondary" onClick={() => {
                      setClaimingItemId(item.id);
                      setClaimStatement("");
                      setClaimEvidenceUrl("");
                      setClaimAttested(false);
                    }}>{claim?.status === "rejected" ? "Resubmit ownership claim" : "Request ownership verification"}</Button>
                  )}
                </div>
              ) : null}
            </div>
          </article>
          );
        })}
      </div>
      {!items.length ? <p className="text-sm text-mute">{sheet === "flash" ? "No flash designs yet." : "No portfolio pieces yet."}</p> : null}
    </div>
  );
}

const blankService = (styleId: string): Omit<Service, "id" | "artistId"> => ({
  name: "",
  description: "",
  styleIds: styleId ? [styleId] : [],
  minPrice: 150,
  maxPrice: 400,
  durationMinutes: 120,
  customDesign: true,
});

export function ArtistServices() {
  const artist = useSignedArtist();
  const { state, addArtistService, editService, removeService } = useDemo();
  const [draft, setDraft] = useState(blankService(artist?.styleIds[0] ?? ""));
  const [editing, setEditing] = useState<Service | null>(null);
  if (!artist) return null;
  const services = servicesFor(state, artist.id);
  return (
    <div className="grid gap-6">
      <PageHeader eyebrow="Artist" title="Services and pricing" description="Starting price on your public card follows the lowest non-consult minimum." />
      <form className="grid gap-3 border border-line bg-white p-4" onSubmit={(event) => { event.preventDefault(); if (!addArtistService(draft)) setDraft(blankService(artist.styleIds[0] ?? "")); }}>
        <ServiceFields value={draft} styles={state.styles} onChange={setDraft} />
        <Button type="submit">Create service</Button>
      </form>
      <ul className="grid gap-3">
        {services.map((service) => (
          <li key={service.id} className="border border-line bg-white p-4">
            {editing?.id === service.id ? (
              <form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); if (!editService(service.id, editing)) setEditing(null); }}>
                <ServiceFields value={editing} styles={state.styles} onChange={(next) => setEditing({ ...editing, ...next })} />
                <Button type="submit">Save service</Button>
              </form>
            ) : (
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-medium">{service.name}</h2>
                  <p className="mt-1 text-sm text-mute">{service.description}</p>
                  <p className="mt-2 text-sm">{money(service.minPrice)}–{money(service.maxPrice)} · {formatDuration(service.durationMinutes)}{service.customDesign ? " · Custom drawing" : ""}</p>
                </div>
                <div className="flex gap-2">
                  <Button type="button" variant="secondary" onClick={() => setEditing(service)}>Edit</Button>
                  <Button type="button" variant="ghost" onClick={() => removeService(service.id)}>Delete</Button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ServiceFields({ value, onChange, styles }: { value: Omit<Service, "id" | "artistId">; onChange: (value: Omit<Service, "id" | "artistId">) => void; styles: TattooStyle[] }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Field label="Name"><TextInput value={value.name} onChange={(event) => onChange({ ...value, name: event.target.value })} required /></Field>
      <Field label="Duration (minutes)"><TextInput inputMode="numeric" value={value.durationMinutes} onChange={(event) => onChange({ ...value, durationMinutes: Number(event.target.value) })} /></Field>
      <Field label="Minimum price"><TextInput inputMode="numeric" value={value.minPrice} onChange={(event) => onChange({ ...value, minPrice: Number(event.target.value) })} /></Field>
      <Field label="Maximum price"><TextInput inputMode="numeric" value={value.maxPrice} onChange={(event) => onChange({ ...value, maxPrice: Number(event.target.value) })} /></Field>
      <div className="md:col-span-2"><Field label="Description"><Area value={value.description} onChange={(event) => onChange({ ...value, description: event.target.value })} /></Field></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value.customDesign} onChange={(event) => onChange({ ...value, customDesign: event.target.checked })} /> Custom drawing available</label>
      <div className="md:col-span-2 flex flex-wrap gap-3">
        {styles.map((style) => (
          <label key={style.id} className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={value.styleIds.includes(style.id)} onChange={() => onChange({ ...value, styleIds: value.styleIds.includes(style.id) ? value.styleIds.filter((id) => id !== style.id) : [...value.styleIds, style.id] })} />
            {style.name}
          </label>
        ))}
      </div>
    </div>
  );
}

export function ArtistCalendar() {
  const artist = useSignedArtist();
  const { state, toggleDay, saveHours, act, toast } = useDemo();
  const [month, setMonth] = useState("2026-11");
  const [selected, setSelected] = useState("2026-11-18");
  const [hours, setHours] = useState(artist?.workingHours ?? []);
  useEffect(() => { if (artist) setHours(artist.workingHours); }, [artist]);
  if (!artist) return null;
  const dayBookings = state.bookings.filter((booking) => booking.artistId === artist.id && (booking.appointmentDate === selected || booking.requestedDate === selected));
  const slotsByDate = Object.fromEntries(artist.availability.map((day) => [
    day.date,
    appointmentSlotsForDate(artist, day.date, state.bookings, undefined, undefined, scheduleRules(artist)),
  ]));
  return (
    <div className="grid gap-6">
      <PageHeader eyebrow="Artist" title="Availability" description="Confirmed appointments reserve their time slots. Move one to any open time, or block a day to close the public calendar." />
      <AppointmentsAvailability artist={artist} />
      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <MonthCalendar
          month={month}
          onMonth={setMonth}
          days={artist.availability}
          slotsByDate={slotsByDate}
          selected={selected}
          onPick={(date) => {
            setSelected(date);
            const status = artist.availability.find((day) => day.date === date)?.status;
            const slots = slotsByDate[date];
            const noAvailableTimes = slots && slots.available.length === 0;
            if (date >= "2026-11-10" && status !== "booked" && !noAvailableTimes) toggleDay(date);
          }}
        />
        <div>
          <h2 className="font-display text-2xl">{formatDate(selected)}</h2>
          <BookingCards bookings={dayBookings} role="artist" empty="No appointments on this day." />
          <div className="mt-4 grid gap-4">
            {dayBookings.filter((booking) => booking.appointmentDate === selected && canReschedule(booking.status)).map((booking) => (
              <div key={booking.id} className="border border-line bg-white p-4">
                <MoveAppointment
                  booking={booking}
                  onAct={(action) => {
                    const error = act(booking.id, action);
                    if (!error) toast("Appointment moved.");
                  }}
                />
              </div>
            ))}
          </div>
          <form className="mt-6 grid gap-2" onSubmit={(event) => { event.preventDefault(); saveHours(hours); }}>
            <h2 className="font-display text-2xl">Working hours</h2>
            {hours.map((day, index) => (
              <div key={WEEKDAYS[day.day]} className="grid grid-cols-1 gap-2 border-b border-line py-3 text-sm last:border-b-0 sm:grid-cols-[7rem_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-center sm:border-0 sm:py-1">
                <span>{weekdayName(day.day)}</span>
                <input aria-label={`${weekdayName(day.day)} opens`} type="time" value={day.open} disabled={day.closed} className="w-full min-w-0" onChange={(event) => setHours(hours.map((item, itemIndex) => itemIndex === index ? { ...item, open: event.target.value } : item))} />
                <input aria-label={`${weekdayName(day.day)} closes`} type="time" value={day.close} disabled={day.closed} className="w-full min-w-0" onChange={(event) => setHours(hours.map((item, itemIndex) => itemIndex === index ? { ...item, close: event.target.value } : item))} />
                <label className="flex items-center gap-1"><input type="checkbox" checked={day.closed} onChange={(event) => setHours(hours.map((item, itemIndex) => itemIndex === index ? { ...item, closed: event.target.checked } : item))} /> Closed</label>
              </div>
            ))}
            <Button type="submit">Save hours</Button>
          </form>
        </div>
      </div>
    </div>
  );
}

export function ArtistBookings() {
  const artist = useSignedArtist();
  const { state } = useDemo();
  const [tab, setTab] = useState("requests");
  if (!artist) return null;
  const mine = state.bookings.filter((booking) => booking.artistId === artist.id);
  const groups: Record<string, typeof mine> = {
    requests: mine.filter((booking) => isOpenBooking(booking.status)),
    upcoming: mine.filter((booking) => booking.status === "confirmed"),
    completed: mine.filter((booking) => booking.status === "completed"),
    closed: mine.filter((booking) => ["declined", "cancelled", "disputed", "refunded"].includes(booking.status)),
  };
  return (
    <div className="grid gap-6">
      <PageHeader eyebrow="Artist" title="Bookings" description="Accept a request, move an appointment to another open time, or mark a confirmed sitting complete." />
      <Tabs tabs={[{ id: "requests", label: "Requests" }, { id: "upcoming", label: "Upcoming" }, { id: "completed", label: "Completed" }, { id: "closed", label: "Closed" }]} value={tab} onChange={setTab} />
      <BookingCards bookings={groups[tab] ?? []} role="artist" empty="Nothing in this tab." />
    </div>
  );
}

export function ArtistEarnings() {
  const artist = useSignedArtist();
  const { state } = useDemo();
  if (!artist) return null;
  const finance = artistFinance(state, artist.id);
  return (
    <div className="grid gap-6">
      <PageHeader eyebrow="Artist" title="Earnings" description="The platform commission is deducted from the artist side of each payment." />
      <StatGrid items={[
        { label: "Recorded artist net", value: money(finance.net), note: "Deposits, balances, and refunds." },
        { label: "Commission deducted", value: money(finance.commission) },
        { label: "Unsettled balances", value: money(finance.unsettled), note: "Confirmed sittings not yet completed." },
        { label: "November net", value: money(finance.monthNet) },
      ]} />
      <TransactionTable rows={finance.transactions} />
    </div>
  );
}

function TransactionTable({ rows }: { rows: ReturnType<typeof artistFinance>["transactions"] }) {
  const { state } = useDemo();
  if (!rows.length) return <Empty title="No transactions" body="Payments will show up here." />;
  return (
    <div className="overflow-x-auto border border-line bg-white">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="border-b border-line text-xs uppercase tracking-[0.14em] text-mute">
          <tr><th className="px-3 py-3">When</th><th>Type</th><th>Booking</th><th>Amount</th><th>Commission</th><th>Artist net</th></tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-line">
              <td className="px-3 py-3">{formatDate(row.createdAt)}</td>
              <td>{row.type}</td>
              <td>{state.bookings.find((booking) => booking.id === row.bookingId)?.serviceName}</td>
              <td>{money(row.amount)}</td>
              <td>{money(row.commission)}</td>
              <td>{money(row.artistNet)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ShopHiring() {
  const { state, session, hireArtist } = useDemo();
  const shop = (Array.isArray(state.shops) ? state.shops : []).find((item) => item.id === session?.userId);
  const [q, setQ] = useState("");
  const [artistId, setArtistId] = useState("");
  const [roleTitle, setRoleTitle] = useState("");
  const [message, setMessage] = useState("");
  const [startDate, setStartDate] = useState("");
  const [error, setError] = useState("");
  const artists = state.artists.filter((artist) => {
    if (!shop || artist.verificationStatus !== "approved") return false;
    if (!q) return true;
    return `${artist.name} ${artist.studioName} ${artist.neighborhood} ${artist.borough} ${artist.specialties.join(" ")}`
      .toLowerCase()
      .includes(q.toLowerCase());
  });
  const requests = (Array.isArray(state.hireRequests) ? state.hireRequests : [])
    .filter((request) => request.shopId === shop?.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const artistPage = useMobileBatch(artists.map((artist) => artist.id).join("|"));
  const requestPage = useMobileBatch(requests.map((request) => request.id).join("|"));
  if (!shop) return null;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    const result = hireArtist({ artistId, roleTitle, message, startDate });
    if (result.error) setError(result.error);
    else {
      setArtistId("");
      setRoleTitle("");
      setMessage("");
      setStartDate("");
    }
  }

  return (
    <div className="grid gap-8">
      <PageHeader eyebrow="Tattoo shop" title="Hire artists" description="Send hiring requests only to verified artists with accounts on BLACKLINE." />
      <form className="grid max-w-3xl gap-4 border border-line bg-white p-5" onSubmit={submit}>
        <Field label="Artist">
          <SelectInput value={artistId} onChange={(event) => setArtistId(event.target.value)}>
            <option value="">Choose an artist</option>
            {artists.map((artist) => (
              <option key={artist.id} value={artist.id}>{artist.name} · {artist.neighborhood}</option>
            ))}
          </SelectInput>
        </Field>
        <Field label="Role or position"><TextInput value={roleTitle} onChange={(event) => setRoleTitle(event.target.value)} placeholder="Resident tattoo artist" /></Field>
        <Field label="Introduction and offer"><Area value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Tell the artist about the role, schedule, and studio." /></Field>
        <Field label="Expected start date"><TextInput type="date" value={startDate} min="2026-11-10" onChange={(event) => setStartDate(event.target.value)} /></Field>
        {error ? <p role="alert" className="text-sm">{error}</p> : null}
        <Button type="submit" className="justify-self-start">Send hire request</Button>
      </form>

      <section>
        <PageHeader eyebrow="Artist directory" title="Find platform artists" />
        <TextInput value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search artist, studio, location, or specialty" aria-label="Search artists" />
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {artists.map((artist, index) => (
            <article key={artist.id} className={cn("border border-line bg-white p-4", artistPage.itemClass(index))}>
              <div className="flex items-center gap-3">
                <Photo src={artist.photo} alt="" className="h-16 w-14" />
                <div>
                  <p className="font-medium">{artist.name}</p>
                  <p className="text-xs text-mute">{artist.neighborhood}, {artist.borough}</p>
                </div>
              </div>
              <p className="mt-3 text-sm text-mute">{artist.specialties.slice(0, 3).join(" · ")}</p>
              <div className="mt-4 flex gap-2">
                <Button href={`/artists/${artist.slug}`} variant="secondary">View profile</Button>
                <Button type="button" onClick={() => setArtistId(artist.id)}>Hire</Button>
              </div>
            </article>
          ))}
        </div>
        {artistPage.more(artists.length)}
      </section>

      <section>
        <h2 className="mb-4 font-display text-2xl">Hire requests</h2>
        {requests.length ? (
          <>
          <ul className="border border-line bg-white">
            {requests.map((request, index) => {
              const artist = state.artists.find((item) => item.id === request.artistId);
              return (
                <li key={request.id} className={cn("border-b border-line p-4 last:border-b-0", requestPage.itemClass(index))}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{artist?.name ?? "Artist"} · {request.roleTitle}</p>
                      <p className="mt-1 text-sm text-mute">{request.message}</p>
                      <p className="mt-2 text-xs text-mute">Start date: {formatDate(request.startDate)}</p>
                    </div>
                    <StatusPill status={request.status === "accepted" ? "confirmed" : request.status === "declined" ? "declined" : "pending"} />
                  </div>
                </li>
              );
            })}
          </ul>
          {requestPage.more(requests.length)}
          </>
        ) : <Empty title="No hire requests" body="Send the first request to a verified artist." />}
      </section>
    </div>
  );
}

export function ArtistHiring() {
  const { state, session, respondToHire } = useDemo();
  const requests = (Array.isArray(state.hireRequests) ? state.hireRequests : [])
    .filter((request) => request.artistId === session?.userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const page = useMobileBatch(requests.map((request) => request.id).join("|"));
  return (
    <div className="grid gap-6">
      <PageHeader eyebrow="Artist" title="Shop hire requests" description="Accepting a request adds the shop association to your artist profile." />
      {requests.length ? (
        <>
        <ul className="border border-line bg-white">
          {requests.map((request, index) => {
            const shop = state.shops.find((item) => item.id === request.shopId);
            return (
              <li key={request.id} className={cn("border-b border-line p-5 last:border-b-0", page.itemClass(index))}>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="font-medium">{shop?.name ?? "Tattoo shop"} · {request.roleTitle}</p>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-mute">{request.message}</p>
                    <p className="mt-2 text-xs text-mute">Start date: {formatDate(request.startDate)}</p>
                  </div>
                  {request.status === "pending" ? (
                    <div className="flex gap-2">
                      <Button type="button" onClick={() => respondToHire(request.id, "accepted")}>Accept</Button>
                      <Button type="button" variant="secondary" onClick={() => respondToHire(request.id, "declined")}>Decline</Button>
                    </div>
                  ) : <StatusPill status={request.status === "accepted" ? "confirmed" : "declined"} />}
                </div>
              </li>
            );
          })}
        </ul>
        {page.more(requests.length)}
        </>
      ) : <Empty title="No shop hire requests" body="Verified shops can invite you from your artist profile." />}
    </div>
  );
}

export function ShopOverview() {
  const { state, session } = useDemo();
  const shop = Array.isArray(state.shops)
    ? state.shops.find((item) => item.id === session?.userId)
    : null;
  const artists = shop
    ? state.artists.filter((artist) => (artist.shopIds ?? []).includes(shop.id) && artist.verificationStatus === "approved")
    : [];
  const page = useMobileBatch(artists.map((artist) => artist.id).join("|"));
  if (!shop) return null;
  return (
    <div className="grid gap-8">
      <PageHeader eyebrow="Tattoo shop" title={shop.name} description="Independent artists with a current association to this shop." />
      <StatGrid items={[
        { label: "Associated artists", value: String(artists.length) },
        { label: "Approved artists", value: String(artists.filter((artist) => artist.verificationStatus === "approved").length) },
        { label: "Location", value: `${shop.neighborhood}, ${shop.borough}` },
      ]} />
      <section>
        <h2 className="mb-4 font-display text-2xl">Artists at this shop</h2>
        {artists.length ? (
          <>
          <ul className="border border-line bg-white">
            {artists.map((artist, index) => (
              <li key={artist.id} className={cn("flex items-center justify-between gap-3 border-b border-line px-4 py-3 last:border-b-0", page.itemClass(index))}>
                <span className="flex items-center gap-3">
                  <Photo src={artist.photo} alt="" className="h-14 w-12" />
                  <span>
                    <span className="block font-medium">{artist.name}</span>
                    <span className="block text-sm text-mute">{artist.specialties.slice(0, 3).join(" · ")}</span>
                  </span>
                </span>
                <Button href={`/artists/${artist.slug}`} variant="secondary">View profile</Button>
              </li>
            ))}
          </ul>
          {page.more(artists.length)}
          </>
        ) : <Empty title="No associated artists" body="Approved artists can add this shop from their profile." />}
      </section>
    </div>
  );
}

export function ShopProfileEditor() {
  const { state, session, saveShop, toast } = useDemo();
  const shop = Array.isArray(state.shops)
    ? state.shops.find((item) => item.id === session?.userId)
    : null;
  const [form, setForm] = useState<TattooShop | null>(shop ?? null);
  useEffect(() => setForm(shop ?? null), [shop]);
  if (!form || !shop) return null;
  return (
    <form className="grid max-w-2xl gap-4" onSubmit={(event) => { event.preventDefault(); saveShop(form); }}>
      <PageHeader eyebrow="Tattoo shop" title="Shop profile" description={shop.email} />
      <Photo src={form.photo} alt="" className="h-28 w-28" />
      <label className="text-sm">Replace photo
        <input className="mt-2 block" type="file" accept="image/*" onChange={async (event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          try { setForm({ ...form, photo: await readImageFile(file, 800) }); }
          catch (reason) { toast(reason instanceof Error ? reason.message : "Could not read that image."); }
        }} />
      </label>
      <Field label="Shop name"><TextInput value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field>
      <Field label="Biography"><Area value={form.bio} onChange={(event) => setForm({ ...form, bio: event.target.value })} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Borough"><SelectInput value={form.borough} onChange={(event) => setForm({ ...form, borough: event.target.value })}>{BOROUGHS.map((item) => <option key={item}>{item}</option>)}</SelectInput></Field>
        <Field label="Neighborhood"><TextInput value={form.neighborhood} onChange={(event) => setForm({ ...form, neighborhood: event.target.value })} /></Field>
      </div>
      <Field label="Address"><TextInput value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} /></Field>
      <Field label="Phone"><TextInput value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></Field>
      <Field label="Website"><TextInput value={form.website} onChange={(event) => setForm({ ...form, website: event.target.value })} /></Field>
      <Button type="submit" className="justify-self-start">Save shop profile</Button>
    </form>
  );
}

export function AdminOverview() {
  const { state } = useDemo();
  const stats = adminStats(state);
  const activity = state.activity.filter((item) => item.role === "admin").slice(0, 5);
  return (
    <div className="grid gap-8">
      <PageHeader eyebrow="Administrator" title="Marketplace" description="Totals across artists, customers, bookings, and payments." />
      <StatGrid items={[
        { label: "Customers", value: String(stats.customers) },
        { label: "Artists", value: String(stats.artists) },
        { label: "Pending applications", value: String(stats.pendingArtists) },
        { label: "Approved artists", value: String(stats.approvedArtists) },
        { label: "Suspended", value: String(stats.suspendedArtists) },
        { label: "Bookings", value: String(stats.bookings) },
        { label: "Completed", value: String(stats.completed) },
        { label: "Transaction volume", value: money(stats.volume) },
        { label: "Commission", value: money(stats.commission) },
      ]} />
      <section>
        <h2 className="mb-3 font-display text-2xl">Recent admin activity</h2>
        <ul className="text-sm">{activity.map((item) => <li key={item.id} className="border-b border-line py-2">{item.text}</li>)}</ul>
      </section>
    </div>
  );
}

export function AdminArtists() {
  const { state } = useDemo();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const artists = state.artists.filter((artist) => {
    const matches = !q || `${artist.name} ${artist.studioName} ${artist.borough}`.toLowerCase().includes(q.toLowerCase());
    return matches && (status === "all" || artist.verificationStatus === status);
  });
  const page = useMobileBatch(artists.map((artist) => artist.id).join("|"));
  return (
    <div className="grid gap-6">
      <PageHeader eyebrow="Administrator" title="Artists" />
      <div className="grid gap-3 md:grid-cols-[1fr_220px]">
        <TextInput value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search artists" aria-label="Search artists" />
        <SelectInput aria-label="Verification" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="all">All statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="suspended">Suspended</option>
        </SelectInput>
      </div>
      <ul className="border border-line bg-white">
        {artists.map((artist, index) => (
          <li key={artist.id} className={cn("flex items-center justify-between gap-3 border-b border-line px-4 py-3 last:border-b-0", page.itemClass(index))}>
            <span><span className="block font-medium">{artist.name}</span><span className="text-sm text-mute">{artist.studioName} · {verificationLabel(artist.verificationStatus)}</span></span>
            <Button href={`/admin/artists/detail?id=${artist.id}`} variant="secondary">Review</Button>
          </li>
        ))}
      </ul>
      {page.more(artists.length)}
    </div>
  );
}

export function AdminArtistDetail() {
  const params = useSearchParams();
  const { state, verifyArtist, featureArtist } = useDemo();
  const artist = state.artists.find((item) => item.id === params.get("id"));
  const [note, setNote] = useState(artist?.verificationNote ?? "");
  useEffect(() => setNote(artist?.verificationNote ?? ""), [artist]);
  if (!artist) return <Empty title="Artist not found" body="That application could not be found." />;
  return (
    <div className="grid gap-6">
      <PageHeader eyebrow="License review" title={artist.name} description={artist.verificationNote} action={<Button href={`/artists/${artist.slug}`} variant="secondary">Public profile</Button>} />
      <dl className="grid gap-3 border border-line bg-white p-5 text-sm md:grid-cols-2">
        <div><dt className="text-mute">Status</dt><dd>{verificationLabel(artist.verificationStatus)}</dd></div>
        <div><dt className="text-mute">License</dt><dd>{artist.license.licenseNumber}</dd></div>
        <div><dt className="text-mute">Type</dt><dd>{artist.license.licenseType}</dd></div>
        <div><dt className="text-mute">Issued by</dt><dd>{artist.license.issuedBy}</dd></div>
        <div><dt className="text-mute">Expires</dt><dd>{formatDate(artist.license.expiresOn)}</dd></div>
        <div><dt className="text-mute">Bloodborne training</dt><dd>{formatDate(artist.license.bloodbornePathogenDate)}</dd></div>
        <div><dt className="text-mute">Studio permit</dt><dd>{artist.license.studioPermit}</dd></div>
        <div><dt className="text-mute">Studio</dt><dd>{artist.studioAddress}</dd></div>
      </dl>
      <p className="text-sm">{artist.license.notes}</p>
      <section className="grid gap-3 border border-line bg-white p-5 text-sm">
        <h2 className="font-medium">License photo</h2>
        {artist.license.document ? (
          <>
            <Photo src={artist.license.document} alt={`${artist.name} license`} className="block max-h-[32rem] w-auto max-w-full" />
            <p className="text-mute">Compare the number, name, and expiration on the photo with the details above.</p>
          </>
        ) : (
          <p className="text-mute">No license photo was uploaded with this application.</p>
        )}
      </section>
      <Field label="Review note"><Area value={note} onChange={(event) => setNote(event.target.value)} /></Field>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={() => verifyArtist(artist.id, "approved", note)}>Approve</Button>
        <Button type="button" variant="secondary" onClick={() => verifyArtist(artist.id, "rejected", note)}>Reject</Button>
        <Button type="button" variant="secondary" onClick={() => verifyArtist(artist.id, "suspended", note)}>Suspend</Button>
        <Button type="button" variant="ghost" onClick={() => featureArtist(artist.id)}>{artist.featured ? "Unfeature" : "Feature"}</Button>
      </div>
    </div>
  );
}

export function AdminCustomers() {
  const { state } = useDemo();
  const [q, setQ] = useState("");
  const customers = state.customers.filter((customer) => `${customer.name} ${customer.email} ${customer.neighborhood}`.toLowerCase().includes(q.toLowerCase()));
  const page = useMobileBatch(customers.map((customer) => customer.id).join("|"));
  return (
    <div className="grid gap-6">
      <PageHeader eyebrow="Administrator" title="Customers" />
      <TextInput value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search customers" aria-label="Search customers" />
      <ul className="border border-line bg-white">
        {customers.map((customer, index) => (
          <li key={customer.id} className={cn("flex items-center justify-between gap-3 border-b border-line px-4 py-3 last:border-b-0", page.itemClass(index))}>
            <span><span className="block font-medium">{customer.name}</span><span className="text-sm text-mute">{customer.email} · {customer.status}</span></span>
            <Button href={`/admin/customers/detail?id=${customer.id}`} variant="secondary">Open</Button>
          </li>
        ))}
      </ul>
      {page.more(customers.length)}
    </div>
  );
}

export function AdminCustomerDetail() {
  const params = useSearchParams();
  const { state, setCustomerAccess } = useDemo();
  const customer = state.customers.find((item) => item.id === params.get("id"));
  if (!customer) return <Empty title="Customer not found" body="That account could not be found." />;
  const bookings = state.bookings.filter((booking) => booking.customerId === customer.id);
  return (
    <div className="grid gap-6">
      <PageHeader eyebrow="Customer" title={customer.name} description={`${customer.email} · ${customer.neighborhood}, ${customer.borough}`} />
      <Photo src={customer.photo} alt="" className="h-28 w-28" />
      <p className="max-w-2xl text-sm leading-6">{customer.bio}</p>
      <SocialLinkList socials={customer.socials} />
      <p className="text-sm">Status: {customer.status} · Phone {customer.phone}</p>
      <div className="flex gap-2">
        <Button type="button" variant="secondary" onClick={() => setCustomerAccess(customer.id, "suspended")}>Suspend</Button>
        <Button type="button" onClick={() => setCustomerAccess(customer.id, "active")}>Reactivate</Button>
      </div>
      <BookingCards bookings={bookings} role="admin" empty="No bookings for this customer." />
    </div>
  );
}

export function AdminBookings() {
  const { state } = useDemo();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const bookings = state.bookings.filter((booking) => {
    const artist = state.artists.find((item) => item.id === booking.artistId);
    const customer = state.customers.find((item) => item.id === booking.customerId);
    const haystack = `${booking.serviceName} ${artist?.name ?? ""} ${customer?.name ?? ""}`.toLowerCase();
    return haystack.includes(q.toLowerCase()) && (status === "all" || booking.status === status);
  });
  const statuses: Array<BookingStatus | "all"> = ["all", "pending", "artist_proposed_changes", "awaiting_customer_confirmation", "awaiting_deposit", "confirmed", "completed", "declined", "cancelled", "disputed", "refunded"];
  return (
    <div className="grid gap-6">
      <PageHeader eyebrow="Administrator" title="Bookings" description="Review history. Status changes still follow the booking rules." />
      <div className="grid gap-3 md:grid-cols-[1fr_260px]">
        <TextInput value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search bookings" aria-label="Search bookings" />
        <SelectInput aria-label="Status" value={status} onChange={(event) => setStatus(event.target.value)}>
          {statuses.map((item) => <option key={item} value={item}>{item === "all" ? "All statuses" : item.replaceAll("_", " ")}</option>)}
        </SelectInput>
      </div>
      <BookingCards bookings={bookings} role="admin" empty="No bookings match." />
    </div>
  );
}

export function AdminFinance() {
  const { state } = useDemo();
  const stats = adminStats(state);
  return (
    <div className="grid gap-6">
      <PageHeader eyebrow="Administrator" title="Finance" description="Transaction volume, commission, artist net, and refunds from every recorded payment." />
      <StatGrid items={[
        { label: "Volume", value: money(stats.volume) },
        { label: "Commission revenue", value: money(stats.commission) },
        { label: "Artist earnings", value: money(stats.artistNet) },
        { label: "Refunds", value: money(stats.refunds) },
      ]} />
      <TransactionTable rows={state.transactions} />
    </div>
  );
}

export function AdminMarketplace() {
  const { state, editStyle, removeStyle, editCategory, removeCategory, featureArtist, moderateReview, resolveReport, reviewDesignOwnershipClaim, suspendReportedArtist } = useDemo();
  const [style, setStyle] = useState<TattooStyle>({ id: "", name: "", slug: "", description: "", image: state.styles[0]?.image ?? "" });
  const [category, setCategory] = useState<Category>({ id: "", name: "", description: "" });
  const [ownershipNotes, setOwnershipNotes] = useState<Record<string, string>>({});
  const approvedArtists = state.artists.filter((artist) => artist.verificationStatus === "approved");
  const featuredPage = useMobileBatch(approvedArtists.map((artist) => artist.id).join("|"));
  const reports = [...state.reports].sort((a, b) => Number(b.status === "open") - Number(a.status === "open") || (a.createdAt < b.createdAt ? 1 : -1));
  const reportPage = useMobileBatch(reports.map((report) => report.id).join("|"));
  const reviewPage = useMobileBatch(state.reviews.map((review) => review.id).join("|"));
  const ownershipClaims = state.designOwnershipRequests
    .filter((request) => request.status === "pending" && latestDesignOwnershipRequest(state, request.portfolioItemId)?.id === request.id)
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  return (
    <div className="grid gap-10">
      <PageHeader eyebrow="Administrator" title="Marketplace" description="Styles, categories, featured artists, design ownership claims, reports, and reviews." />
      <section className="grid gap-3">
        <h2 className="font-display text-2xl">Styles</h2>
        <form className="grid gap-3 border border-line bg-white p-4 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); if (!editStyle(style)) setStyle({ id: "", name: "", slug: "", description: "", image: state.styles[0]?.image ?? "" }); }}>
          <Field label="Name"><TextInput value={style.name} onChange={(event) => setStyle({ ...style, name: event.target.value })} /></Field>
          <Field label="Description"><TextInput value={style.description} onChange={(event) => setStyle({ ...style, description: event.target.value })} /></Field>
          <Button type="submit">Save style</Button>
        </form>
        <ul className="text-sm">{state.styles.map((item) => <li key={item.id} className="flex items-center justify-between border-b border-line py-2"><span>{item.name}</span><button type="button" className="text-mute" onClick={() => removeStyle(item.id)}>Delete</button></li>)}</ul>
      </section>
      <section className="grid gap-3">
        <h2 className="font-display text-2xl">Categories</h2>
        <form className="grid gap-3 border border-line bg-white p-4" onSubmit={(event) => { event.preventDefault(); if (!editCategory(category)) setCategory({ id: "", name: "", description: "" }); }}>
          <Field label="Name"><TextInput value={category.name} onChange={(event) => setCategory({ ...category, name: event.target.value })} /></Field>
          <Field label="Description"><TextInput value={category.description} onChange={(event) => setCategory({ ...category, description: event.target.value })} /></Field>
          <Button type="submit">Save category</Button>
        </form>
        <ul className="text-sm">{state.categories.map((item) => <li key={item.id} className="flex justify-between border-b border-line py-2"><span>{item.name}</span><button type="button" className="text-mute" onClick={() => removeCategory(item.id)}>Delete</button></li>)}</ul>
      </section>
      <section>
        <h2 className="font-display text-2xl">Featured artists</h2>
        <ul className="mt-3 border border-line bg-white">
          {approvedArtists.map((artist, index) => (
            <li key={artist.id} className={cn("flex items-center justify-between border-b border-line px-4 py-3 text-sm last:border-b-0", featuredPage.itemClass(index))}>
              <span>{artist.name}</span>
              <Button type="button" variant="secondary" onClick={() => featureArtist(artist.id)}>{artist.featured ? "Featured" : "Feature"}</Button>
            </li>
          ))}
        </ul>
        {featuredPage.more(approvedArtists.length)}
      </section>
      <section>
        <h2 className="font-display text-2xl">Design ownership claims</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-mute">Compare the artist’s statement, supporting evidence, and platform publication time against other posts. Approve only after due diligence confirms the artist was first to publish this design.</p>
        {ownershipClaims.length ? (
          <ul className="mt-4 grid gap-4">
            {ownershipClaims.map((request) => {
              const piece = state.portfolio.find((item) => item.id === request.portfolioItemId);
              const artist = state.artists.find((item) => item.id === request.artistId);
              if (!piece || !artist) return null;
              return (
                <li key={request.id} className="grid gap-4 border border-line bg-white p-4 md:grid-cols-[10rem_1fr]">
                  <Photo src={piece.image} alt={piece.title} className="aspect-[4/5] w-full" />
                  <div className="grid content-start gap-3">
                    <div>
                      <h3 className="font-medium">{piece.title} · {artist.name}</h3>
                      <p className="mt-1 text-xs text-mute">{piece.category} · Published on BLACKLINE: {piece.createdAt ? formatDateTime(piece.createdAt) : "date not recorded for this older portfolio piece"}</p>
                    </div>
                    <div className="flex flex-wrap gap-4 text-sm">
                      <Link href={`/artwork/?id=${piece.id}`} className="underline">Open this design</Link>
                      <Link href="/" className="underline">Compare with designs on Discover</Link>
                    </div>
                    <p className="text-sm leading-6">{request.statement}</p>
                    {request.evidenceUrl ? <a href={request.evidenceUrl} target="_blank" rel="noopener noreferrer" className="text-sm underline">Open supporting evidence</a> : <p className="text-xs text-mute">No external evidence link was provided.</p>}
                    <Field label="Review note (required when rejecting)">
                      <Area value={ownershipNotes[request.id] ?? ""} onChange={(event) => setOwnershipNotes((current) => ({ ...current, [request.id]: event.target.value }))} />
                    </Field>
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" variant="secondary" onClick={() => {
                        const error = reviewDesignOwnershipClaim(request.id, "approved", ownershipNotes[request.id] ?? "");
                        if (!error) setOwnershipNotes((current) => {
                          const next = { ...current };
                          delete next[request.id];
                          return next;
                        });
                      }}>Approve and add badge</Button>
                      <Button type="button" variant="ghost" disabled={!ownershipNotes[request.id]?.trim()} onClick={() => {
                        const error = reviewDesignOwnershipClaim(request.id, "rejected", ownershipNotes[request.id] ?? "");
                        if (!error) setOwnershipNotes((current) => {
                          const next = { ...current };
                          delete next[request.id];
                          return next;
                        });
                      }}>Reject claim</Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : <p className="mt-3 text-sm text-mute">No design ownership claims are waiting for review.</p>}
      </section>
      <section>
        <h2 className="font-display text-2xl">Reports</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-mute">Customer reports arrive here. Review the account, then dismiss the report, close it, or suspend the artist.</p>
        <ul className="mt-3 grid gap-3">
          {reports.map((report, index) => {
            const reporter = state.customers.find((customer) => customer.id === report.reporterId);
            const reportedArtist = report.type === "account" ? state.artists.find((artist) => artist.id === report.targetId) : null;
            return (
              <li key={report.id} className={cn("border border-line bg-white p-4 text-sm", reportPage.itemClass(index))}>
                <p className="font-medium">{report.targetLabel}</p>
                <p className="mt-1 text-xs uppercase tracking-[0.14em] text-mute">{report.type} · {report.status} · {formatDate(report.createdAt)}</p>
                <p className="mt-3 leading-6">{report.reason}</p>
                <p className="mt-2 text-xs text-mute">From {reporter?.name ?? "a customer"}</p>
                {reportedArtist ? <p className="mt-1 text-xs text-mute">Account status: {reportedArtist.verificationStatus}</p> : null}
                <div className="mt-3 flex flex-wrap gap-2">
                  {report.type === "account" ? <Button href={`/admin/artists/detail?id=${report.targetId}`} variant="secondary">Open artist</Button> : null}
                  {report.status === "open" && reportedArtist?.verificationStatus === "approved" ? <Button type="button" onClick={() => suspendReportedArtist(report.id)}>Suspend artist</Button> : null}
                  {report.status === "open" ? <Button type="button" variant="secondary" onClick={() => resolveReport(report.id, "reviewed")}>Mark reviewed</Button> : null}
                  {report.status === "open" ? <Button type="button" variant="ghost" onClick={() => resolveReport(report.id, "dismissed")}>Dismiss</Button> : null}
                </div>
              </li>
            );
          })}
        </ul>
        {reportPage.more(reports.length)}
      </section>
      <section>
        <h2 className="font-display text-2xl">Reviews</h2>
        <ul className="mt-3 grid gap-3">
          {state.reviews.map((review, index) => (
            <li key={review.id} className={cn("border border-line bg-white p-4 text-sm", reviewPage.itemClass(index))}>
              <p className="font-medium">{review.title} · {review.status}</p>
              <p className="mt-1 text-mute">{review.body}</p>
              <div className="mt-3 flex gap-2">
                <Button type="button" variant="secondary" onClick={() => moderateReview(review.id, "published")}>Publish</Button>
                <Button type="button" variant="secondary" onClick={() => moderateReview(review.id, "flagged")}>Flag</Button>
                <Button type="button" variant="ghost" onClick={() => moderateReview(review.id, "removed")}>Remove</Button>
              </div>
            </li>
          ))}
        </ul>
        {reviewPage.more(state.reviews.length)}
      </section>
    </div>
  );
}

export function AdminSettings() {
  const { state, savePlatform, resetDemo } = useDemo();
  const [form, setForm] = useState(state.settings);
  useEffect(() => setForm(state.settings), [state.settings]);
  return (
    <form className="grid max-w-2xl gap-4" onSubmit={(event) => { event.preventDefault(); savePlatform(form); }}>
      <PageHeader eyebrow="Administrator" title="Platform settings" description="Commission applies to new payments. Existing payments stay as recorded." />
      <Field label="Platform name"><TextInput value={form.platformName} onChange={(event) => setForm({ ...form, platformName: event.target.value })} /></Field>
      <Field label="Tagline"><TextInput value={form.tagline} onChange={(event) => setForm({ ...form, tagline: event.target.value })} /></Field>
      <Field label="City"><TextInput value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} /></Field>
      <Field label="Support email"><TextInput value={form.supportEmail} onChange={(event) => setForm({ ...form, supportEmail: event.target.value })} /></Field>
      <Field label="Commission percent"><TextInput inputMode="numeric" value={form.commissionPercent} onChange={(event) => setForm({ ...form, commissionPercent: Number(event.target.value) })} /></Field>
      <Field label="Booking policy"><Area value={form.bookingPolicy} onChange={(event) => setForm({ ...form, bookingPolicy: event.target.value })} /></Field>
      <Field label="Cancellation policy"><Area value={form.cancellationPolicy} onChange={(event) => setForm({ ...form, cancellationPolicy: event.target.value })} /></Field>
      <div className="flex gap-2">
        <Button type="submit">Save settings</Button>
        <Button type="button" variant="secondary" onClick={resetDemo}>Reset demo data</Button>
      </div>
    </form>
  );
}
