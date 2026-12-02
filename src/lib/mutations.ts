import { transitionBooking, type BookingAction } from "@/lib/booking";
import { cancellationPolicyError, cancellationPolicyFor } from "@/lib/cancellation";
import { socialsError, socialsFor } from "@/lib/social";
import { appointmentDurationForService, appointmentSlotsForDate, scheduleRules } from "@/lib/availability";
import { ADMIN_ID, BOROUGHS, DEMO_TODAY, TIME_SLOTS } from "@/lib/constants";
import { deriveState } from "@/lib/derive";
import { latestDesignOwnershipRequest } from "@/lib/design-ownership";
import { addDays, uid, weekdayIndex } from "@/lib/format";
import { normalizeHashtag, parseHashtags } from "@/lib/hashtags";
import { bookingPath, messagePath } from "@/lib/permissions";
import type {
  Actor,
  Artist,
  ArtistSchedule,
  CalendarHold,
  CancellationPolicy,
  Category,
  ChatMessage,
  Customer,
  DemoState,
  DesignOwnershipStatus,
  PlatformSettings,
  PortfolioItem,
  ReferenceImage,
  Report,
  Review,
  Service,
  SocialPost,
  TattooStyle,
  TattooShop,
  HireRequest,
} from "@/lib/types";

export interface Result {
  state: DemoState;
  error?: string;
  id?: string;
}

function fail(state: DemoState, error: string): Result {
  return { state, error };
}

function clock(value: string) {
  const match = /^(\d{2}):(\d{2})/.exec(value);
  return match ? `${match[1]}:${match[2]}` : "";
}

function artistOf(state: DemoState, id: string) {
  return state.artists.find((artist) => artist.id === id) ?? null;
}

export function slotsFor(state: DemoState, artistId: string, date: string, durationMinutes?: number, ignoreBookingId?: string) {
  const artist = artistOf(state, artistId);
  if (!artist) return [];
  const bookings = ignoreBookingId ? state.bookings.filter((item) => item.id !== ignoreBookingId) : state.bookings;
  return appointmentSlotsForDate(artist, date, bookings, durationMinutes, undefined, scheduleRules(artist)).available;
}

function setDay(state: DemoState, artistId: string, date: string, status: "open" | "blocked" | "booked") {
  return {
    ...state,
    artists: state.artists.map((artist) =>
      artist.id === artistId
        ? {
            ...artist,
            availability: artist.availability.map((day) => (day.date === date ? { ...day, status } : day)),
          }
        : artist,
    ),
  };
}

export function applyBookingAction(state: DemoState, bookingId: string, action: BookingAction, actor: Actor, now: string): Result {
  const booking = state.bookings.find((item) => item.id === bookingId);
  if (!booking) return fail(state, "Booking not found.");
  const result = transitionBooking(
    booking,
    action,
    actor,
    state.settings,
    state.transactions,
    now,
    cancellationPolicyFor(artistOf(state, booking.artistId)?.cancellation),
  );
  if (!result.ok) return fail(state, result.error);
  const requestedSlot = action.type === "propose" || action.type === "reschedule"
    ? { date: action.date, time: action.time }
    : action.type === "customer_accept"
      ? { date: booking.proposedDate ?? booking.appointmentDate, time: booking.proposedTime ?? booking.appointmentTime }
      : action.type === "accept" || action.type === "pay_deposit"
        ? { date: booking.appointmentDate, time: booking.appointmentTime }
        : null;
  const durationMinutes = booking.durationMinutes ?? appointmentDurationForService(booking.serviceId, state.services);
  const availability = action.type === "reschedule"
    ? { ...state, bookings: state.bookings.filter((item) => item.id !== bookingId) }
    : state;
  if (requestedSlot && !slotsFor(availability, booking.artistId, requestedSlot.date, durationMinutes).includes(requestedSlot.time as (typeof TIME_SLOTS)[number])) {
    return fail(state, action.type === "reschedule" ? "That time is not open." : "That appointment time is no longer available. Ask the artist to choose another time.");
  }
  const next: DemoState = {
    ...state,
    bookings: state.bookings.map((item) => (item.id === bookingId ? result.booking : item)),
    transactions: [...state.transactions, ...result.transactions.map((item) => ({ ...item, id: uid("tx") }))],
    notifications: [
      ...result.notifications.map((item) => ({ ...item, id: uid("nt"), read: false, createdAt: now })),
      ...state.notifications,
    ],
    activity: [...result.activity.map((item) => ({ ...item, id: uid("act") })), ...state.activity],
  };
  return { state: next, id: bookingId };
}

export interface BookingDraft {
  customerId: string;
  artistId: string;
  serviceId: string | null;
  idea: string;
  placement: string;
  size: string;
  references: ReferenceImage[];
  requestedDate: string;
  requestedTime: string;
  customerBudget: number;
}

export function createBookingRequest(state: DemoState, draft: BookingDraft, actor: Actor, now: string): Result {
  if (actor.role !== "customer" || actor.userId !== draft.customerId) return fail(state, "Sign in as a customer to request an appointment.");
  const customer = state.customers.find((item) => item.id === draft.customerId);
  if (!customer || customer.status !== "active") return fail(state, "This customer account cannot request appointments.");
  const artist = artistOf(state, draft.artistId);
  if (!artist || artist.verificationStatus !== "approved") return fail(state, "This artist is not accepting bookings.");
  const idea = draft.idea.trim();
  if (idea.length < 20) return fail(state, "Describe the tattoo in at least a sentence.");
  if (!draft.placement || !draft.size) return fail(state, "Choose a placement and size.");
  const durationMinutes = appointmentDurationForService(draft.serviceId, state.services);
  if (!slotsFor(state, artist.id, draft.requestedDate, durationMinutes).includes(draft.requestedTime as (typeof TIME_SLOTS)[number])) {
    return fail(state, "That date and time are not open.");
  }
  const budget = Math.round(draft.customerBudget);
  if (!Number.isFinite(budget) || budget <= 0) return fail(state, "Enter a budget greater than zero.");
  let serviceName = "Custom quote";
  if (draft.serviceId) {
    const service = state.services.find((item) => item.id === draft.serviceId && item.artistId === artist.id);
    if (!service) return fail(state, "Choose a service from this artist.");
    serviceName = service.name;
  }
  const id = uid("bk");
  const booking = {
    id,
    customerId: customer.id,
    artistId: artist.id,
    serviceId: draft.serviceId,
    serviceName,
    durationMinutes,
    idea,
    placement: draft.placement,
    size: draft.size,
    references: draft.references.slice(0, 4),
    requestedDate: draft.requestedDate,
    requestedTime: draft.requestedTime,
    appointmentDate: draft.requestedDate,
    appointmentTime: draft.requestedTime,
    proposedDate: null,
    proposedTime: null,
    quote: null,
    deposit: null,
    customerBudget: budget,
    artistNote: "",
    status: "pending" as const,
    createdAt: now,
    updatedAt: now,
    history: [{ at: now, status: "pending" as const, note: "Request submitted.", actor: "customer" as const }],
  };
  const conversation = ensureConversation(state, customer.id, artist.id);
  const message: ChatMessage = {
    id: uid("msg"),
    senderRole: "customer",
    senderId: customer.id,
    body: `Appointment request: ${serviceName} on ${draft.requestedDate} at ${draft.requestedTime}. ${idea}`,
    createdAt: now,
  };
  const withMessage = sendOnto(conversation.state, conversation.conversationId, message);
  return {
    state: {
      ...withMessage,
      bookings: [booking, ...withMessage.bookings],
      notifications: [
        {
          id: uid("nt"),
          userId: artist.id,
          role: "artist",
          title: `New request from ${customer.name}`,
          body: `${serviceName} · ${draft.placement}`,
          href: bookingPath("artist", id),
          read: false,
          createdAt: now,
          kind: "booking",
        },
        {
          id: uid("nt"),
          userId: customer.id,
          role: "customer",
          title: "Request sent",
          body: `${artist.name} can accept, decline, or propose a new time.`,
          href: bookingPath("customer", id),
          read: false,
          createdAt: now,
          kind: "booking",
        },
        ...withMessage.notifications,
      ],
      activity: [
        { id: uid("act"), userId: customer.id, role: "customer", text: `Requested ${serviceName} with ${artist.name}.`, createdAt: now },
        { id: uid("act"), userId: artist.id, role: "artist", text: `${customer.name} requested ${serviceName}.`, createdAt: now },
        ...withMessage.activity,
      ],
    },
    id,
  };
}

export type ArtistPatch = Partial<
  Pick<
    Artist,
    | "name"
    | "bio"
    | "phone"
    | "photo"
    | "borough"
    | "neighborhood"
    | "studioName"
    | "studioAddress"
    | "yearsExperience"
    | "styleIds"
    | "specialties"
    | "shopIds"
    | "socials"
  >
>;

export function updateArtistProfile(state: DemoState, artistId: string, patch: ArtistPatch, actor: Actor): Result {
  if (actor.role !== "artist" || actor.userId !== artistId) return fail(state, "You can only edit your own artist profile.");
  const artist = artistOf(state, artistId);
  if (!artist) return fail(state, "Artist not found.");
  const next = { ...artist, ...patch };
  if (next.name.trim().length < 2) return fail(state, "Enter the name clients should see.");
  if (next.bio.trim().length < 40) return fail(state, "Write a biography of at least a few sentences.");
  if (!BOROUGHS.includes(next.borough as (typeof BOROUGHS)[number])) return fail(state, "Choose a New York borough.");
  if (!next.neighborhood.trim() || !next.studioName.trim() || !next.studioAddress.trim()) {
    return fail(state, "Studio name, neighborhood, and address are required.");
  }
  if (!Number.isInteger(next.yearsExperience) || next.yearsExperience < 0 || next.yearsExperience > 60) {
    return fail(state, "Years of experience should be between 0 and 60.");
  }
  if (!next.styleIds.length || next.styleIds.some((id) => !state.styles.some((style) => style.id === id))) {
    return fail(state, "Select at least one tattoo style.");
  }
  const specialties = next.specialties.map((item) => item.trim()).filter(Boolean).slice(0, 8);
  if (!specialties.length) return fail(state, "Add at least one specialty.");
  const socials = socialsFor(next.socials, next.socials ? "" : next.instagram);
  const socialError = socialsError(socials);
  if (socialError) return fail(state, socialError);
  const saved: Artist = { ...next, name: next.name.trim(), bio: next.bio.trim(), specialties, socials, instagram: socials.instagram };
  return {
    state: deriveState({ ...state, artists: state.artists.map((item) => (item.id === artistId ? saved : item)) }),
  };
}

export function updateCancellationPolicy(state: DemoState, artistId: string, policy: CancellationPolicy, actor: Actor): Result {
  if (actor.role !== "artist" || actor.userId !== artistId) return fail(state, "You can only edit your own cancellation rules.");
  const artist = artistOf(state, artistId);
  if (!artist) return fail(state, "Artist not found.");
  const invalid = cancellationPolicyError({
    noticeHours: policy.noticeHours,
    lateRule: policy.lateRule,
    keepPercent: policy.keepPercent,
    guidelines: policy.guidelines ?? "",
  });
  if (invalid) return fail(state, invalid);
  const next = cancellationPolicyFor(policy);
  next.guidelines = policy.guidelines.trim();
  return {
    state: {
      ...state,
      artists: state.artists.map((item) => (item.id === artistId ? { ...item, cancellation: next } : item)),
    },
  };
}

export function updateArtistShops(state: DemoState, artistId: string, shopIds: string[], actor: Actor): Result {
  if (actor.role !== "artist" || actor.userId !== artistId) return fail(state, "Only the artist can change shop associations.");
  const artist = artistOf(state, artistId);
  if (!artist) return fail(state, "Artist not found.");
  const uniqueIds = [...new Set(shopIds)].filter((id) =>
    Array.isArray(state.shops) && state.shops.some((shop) => shop.id === id && shop.status === "active"),
  );
  return {
    state: {
      ...state,
      artists: state.artists.map((item) =>
        item.id === artistId ? { ...item, shopIds: uniqueIds } : item,
      ),
    },
  };
}

function flashPriceError(price: number | undefined) {
  if (price == null || !Number.isFinite(price) || price < 20 || price > 5000) return "Set a flash price between $20 and $5,000.";
  return null;
}

export function addPortfolio(
  state: DemoState,
  artistId: string,
  input: Omit<PortfolioItem, "id" | "artistId" | "createdAt">,
  actor: Actor,
  now = new Date().toISOString(),
): Result {
  if (actor.role !== "artist" || actor.userId !== artistId) return fail(state, "You can only edit your own portfolio.");
  if (!input.image || !input.title.trim() || !input.description.trim()) return fail(state, "Add an image, title, and description.");
  if (!state.categories.some((category) => category.name === input.category)) return fail(state, "Choose a category.");
  const kind = input.kind === "flash" ? "flash" : "work";
  if (kind === "flash") {
    const priceError = flashPriceError(input.price);
    if (priceError) return fail(state, priceError);
  }
  const item: PortfolioItem = {
    ...input,
    id: uid("pf"),
    artistId,
    title: input.title.trim(),
    description: input.description.trim(),
    createdAt: now,
    kind,
    price: kind === "flash" ? Math.round(input.price ?? 0) : undefined,
    available: kind === "flash" ? input.available !== false : undefined,
  };
  return { state: { ...state, portfolio: [item, ...state.portfolio] }, id: item.id };
}

export function updatePortfolio(state: DemoState, id: string, patch: Partial<PortfolioItem>, actor: Actor): Result {
  const item = state.portfolio.find((entry) => entry.id === id);
  if (!item) return fail(state, "Portfolio piece not found.");
  if (actor.role !== "artist" || actor.userId !== item.artistId) return fail(state, "You can only edit your own portfolio.");
  const next = { ...item, ...patch, id: item.id, artistId: item.artistId, createdAt: item.createdAt };
  next.kind = next.kind === "flash" ? "flash" : "work";
  if (next.kind === "flash") {
    const priceError = flashPriceError(next.price);
    if (priceError) return fail(state, priceError);
    next.price = Math.round(next.price ?? 0);
    next.available = next.available !== false;
  } else {
    next.price = undefined;
    next.available = undefined;
  }
  if (!next.title.trim() || !next.description.trim()) return fail(state, "Title and description are required.");
  if (
    latestDesignOwnershipRequest(state, id)?.status === "approved" &&
    (next.image !== item.image || next.title !== item.title || next.category !== item.category || next.styleId !== item.styleId)
  ) {
    return fail(state, "Remove this piece and upload it again before changing a design with verified ownership.");
  }
  return { state: { ...state, portfolio: state.portfolio.map((entry) => (entry.id === id ? next : entry)) } };
}

export function deletePortfolio(state: DemoState, id: string, actor: Actor): Result {
  const item = state.portfolio.find((entry) => entry.id === id);
  if (!item) return fail(state, "Portfolio piece not found.");
  if (actor.role !== "artist" || actor.userId !== item.artistId) return fail(state, "You can only edit your own portfolio.");
  return {
    state: {
      ...state,
      portfolio: state.portfolio.filter((entry) => entry.id !== id),
      designOwnershipRequests: (state.designOwnershipRequests ?? []).filter((request) => request.portfolioItemId !== id),
    },
  };
}

export interface DesignOwnershipDraft {
  statement: string;
  evidenceUrl: string;
  attested: boolean;
}

export function submitDesignOwnershipRequest(
  state: DemoState,
  portfolioItemId: string,
  draft: DesignOwnershipDraft,
  actor: Actor,
  now: string,
): Result {
  if (actor.role !== "artist") return fail(state, "Only artists can request design ownership verification.");
  const item = state.portfolio.find((entry) => entry.id === portfolioItemId);
  if (!item || item.artistId !== actor.userId) return fail(state, "You can only claim a design in your own portfolio.");

  const requests = state.designOwnershipRequests ?? [];
  const latest = latestDesignOwnershipRequest(state, portfolioItemId);
  if (latest?.status === "pending") return fail(state, "This design already has a claim awaiting review.");
  if (latest?.status === "approved") return fail(state, "This design's ownership has already been verified.");
  const statement = draft.statement.trim();
  if (statement.length < 40) return fail(state, "Explain how you created and first published this design (at least 40 characters).");
  if (!draft.attested) return fail(state, "Confirm that you created this design before submitting your claim.");

  const evidenceUrl = draft.evidenceUrl.trim();
  if (evidenceUrl) {
    try {
      const url = new URL(evidenceUrl);
      if (url.protocol !== "http:" && url.protocol !== "https:") return fail(state, "Evidence links must use http or https.");
    } catch {
      return fail(state, "Enter a valid evidence link or leave the field blank.");
    }
  }

  const request: DemoState["designOwnershipRequests"][number] = {
    id: uid("own"),
    portfolioItemId,
    artistId: actor.userId,
    statement,
    evidenceUrl: evidenceUrl || undefined,
    status: "pending",
    submittedAt: now,
  };
  return {
    state: {
      ...state,
      designOwnershipRequests: [...requests, request],
      notifications: [{
        id: uid("nt"),
        userId: ADMIN_ID,
        role: "admin",
        title: "Design ownership claim",
        body: `${state.artists.find((artist) => artist.id === actor.userId)?.name ?? "An artist"} submitted “${item.title}” for review.`,
        href: "/admin/marketplace",
        read: false,
        createdAt: now,
        kind: "verification",
      }, ...state.notifications],
      activity: [{
        id: uid("act"),
        userId: actor.userId,
        role: "artist",
        text: `Submitted a design ownership claim for ${item.title}.`,
        createdAt: now,
      }, ...state.activity],
    },
    id: request.id,
  };
}

export function reviewDesignOwnershipRequest(
  state: DemoState,
  requestId: string,
  status: Extract<DesignOwnershipStatus, "approved" | "rejected">,
  reviewerNote: string,
  actor: Actor,
  now: string,
): Result {
  if (actor.role !== "admin") return fail(state, "Only an administrator can review design ownership claims.");
  const request = (state.designOwnershipRequests ?? []).find((item) => item.id === requestId);
  if (!request) return fail(state, "Design ownership claim not found.");
  if (request.status !== "pending") return fail(state, "This claim has already been reviewed.");
  if (latestDesignOwnershipRequest(state, request.portfolioItemId)?.id !== request.id) {
    return fail(state, "Only the latest claim for this design can be reviewed.");
  }
  const item = state.portfolio.find((entry) => entry.id === request.portfolioItemId);
  if (!item || item.artistId !== request.artistId) return fail(state, "The claimed portfolio piece is no longer available.");
  const note = reviewerNote.trim();
  if (status === "rejected" && !note) return fail(state, "Add a reason before rejecting a design ownership claim.");

  return {
    state: {
      ...state,
      designOwnershipRequests: (state.designOwnershipRequests ?? []).map((entry) => (
        entry.id === requestId
          ? { ...entry, status, reviewedAt: now, reviewedBy: actor.userId, reviewerNote: note || undefined }
          : entry
      )),
      notifications: [{
        id: uid("nt"),
        userId: request.artistId,
        role: "artist",
        title: status === "approved" ? "Design ownership verified" : "Design claim not approved",
        body: status === "approved"
          ? `Ownership of “${item.title}” has been verified. The design now displays its ownership badge.`
          : `The ownership claim for “${item.title}” was not approved: ${note}`,
        href: "/artist/portfolio",
        read: false,
        createdAt: now,
        kind: "verification",
      }, ...state.notifications],
      activity: [{
        id: uid("act"),
        userId: actor.userId,
        role: "admin",
        text: `${status === "approved" ? "Verified" : "Declined"} the design ownership claim for ${item.title}.`,
        createdAt: now,
      }, ...state.activity],
    },
  };
}

function serviceError(state: DemoState, service: Omit<Service, "id" | "artistId">) {
  if (!service.name.trim() || service.description.trim().length < 12) return "Add a name and a short description.";
  if (!Number.isFinite(service.minPrice) || !Number.isFinite(service.maxPrice) || service.minPrice <= 0) return "Enter a minimum price greater than zero.";
  if (service.maxPrice < service.minPrice) return "Maximum price must be at least the minimum.";
  if (!Number.isFinite(service.durationMinutes) || service.durationMinutes < 15) return "Duration should be at least 15 minutes.";
  if (!service.styleIds.length) return "Select at least one style.";
  if (service.styleIds.some((id) => !state.styles.some((style) => style.id === id))) return "One of those styles is no longer on the platform.";
  return null;
}

export function addService(state: DemoState, artistId: string, input: Omit<Service, "id" | "artistId">, actor: Actor): Result {
  if (actor.role !== "artist" || actor.userId !== artistId) return fail(state, "You can only edit your own services.");
  const error = serviceError(state, input);
  if (error) return fail(state, error);
  const service: Service = {
    ...input,
    id: uid("svc"),
    artistId,
    name: input.name.trim(),
    description: input.description.trim(),
    minPrice: Math.round(input.minPrice),
    maxPrice: Math.round(input.maxPrice),
    durationMinutes: Math.round(input.durationMinutes),
  };
  return { state: deriveState({ ...state, services: [...state.services, service] }), id: service.id };
}

export function updateService(state: DemoState, id: string, patch: Partial<Service>, actor: Actor): Result {
  const current = state.services.find((service) => service.id === id);
  if (!current) return fail(state, "Service not found.");
  if (actor.role !== "artist" || actor.userId !== current.artistId) return fail(state, "You can only edit your own services.");
  const next = { ...current, ...patch, id: current.id, artistId: current.artistId };
  const error = serviceError(state, next);
  if (error) return fail(state, error);
  return {
    state: deriveState({
      ...state,
      services: state.services.map((service) => (service.id === id ? { ...next, name: next.name.trim(), description: next.description.trim() } : service)),
    }),
  };
}

export function deleteService(state: DemoState, id: string, actor: Actor): Result {
  const current = state.services.find((service) => service.id === id);
  if (!current) return fail(state, "Service not found.");
  if (actor.role !== "artist" || actor.userId !== current.artistId) return fail(state, "You can only edit your own services.");
  const remaining = state.services.filter((service) => service.artistId === current.artistId && service.id !== id);
  if (!remaining.length) return fail(state, "Keep at least one service on your profile.");
  return { state: deriveState({ ...state, services: state.services.filter((service) => service.id !== id) }) };
}

export function toggleAvailability(state: DemoState, artistId: string, date: string, actor: Actor): Result {
  if (actor.role !== "artist" || actor.userId !== artistId) return fail(state, "You can only edit your own calendar.");
  if (date < DEMO_TODAY) return fail(state, "Past dates stay as they are.");
  const artist = artistOf(state, artistId);
  const day = artist?.availability.find((item) => item.date === date);
  if (!day) return fail(state, "That date is outside the published calendar.");
  if (day.status === "booked") return fail(state, "This date is fully booked.");
  return { state: setDay(state, artistId, date, day.status === "open" ? "blocked" : "open") };
}

export function updateWorkingHours(state: DemoState, artistId: string, hours: Artist["workingHours"], actor: Actor): Result {
  if (actor.role !== "artist" || actor.userId !== artistId) return fail(state, "You can only edit your own hours.");
  if (hours.length !== 7) return fail(state, "Set hours for every day of the week.");
  for (const day of hours) {
    if (!day.closed && day.open >= day.close) return fail(state, "Closing time has to be after opening time.");
  }
  return {
    state: {
      ...state,
      artists: state.artists.map((artist) => (artist.id === artistId ? { ...artist, workingHours: hours } : artist)),
    },
  };
}

export function updateArtistSchedule(state: DemoState, artistId: string, schedule: ArtistSchedule, actor: Actor): Result {
  if (actor.role !== "artist" || actor.userId !== artistId) return fail(state, "You can only edit your own hours.");
  const artist = artistOf(state, artistId);
  if (!artist) return fail(state, "Artist not found.");
  if (artist.verificationStatus !== "approved") return fail(state, "Only an approved artist can set appointment rules.");
  const bufferMinutes = Math.round(schedule.bufferMinutes);
  const minimumNoticeHours = Math.round(schedule.minimumNoticeHours);
  const bookingWindowDays = Math.round(schedule.bookingWindowDays);
  const breaks = (schedule.breaks ?? []).map((item) => ({ day: item.day, start: clock(item.start), end: clock(item.end) }));
  if (![0, 15, 30, 45, 60].includes(bufferMinutes)) return fail(state, "Choose a buffer of 0, 15, 30, 45, or 60 minutes.");
  if (![0, 24, 48].includes(minimumNoticeHours)) return fail(state, "Choose no notice, 24 hours, or 48 hours.");
  if (![14, 30, 60, 90].includes(bookingWindowDays)) return fail(state, "Choose how far ahead customers can book.");
  if (breaks.length > 7 || breaks.some((item) => item.day < 0 || item.day > 6 || !/^\d{2}:\d{2}$/.test(item.start) || !/^\d{2}:\d{2}$/.test(item.end) || item.start >= item.end)) {
    return fail(state, "Each break needs a weekday and an end time after the start.");
  }
  return {
    state: {
      ...state,
      artists: state.artists.map((item) => item.id === artistId ? { ...item, schedule: { bufferMinutes, minimumNoticeHours, bookingWindowDays, breaks } } : item),
    },
  };
}

export function addCalendarHold(state: DemoState, artistId: string, hold: Pick<CalendarHold, "date" | "start" | "end">, actor: Actor): Result {
  if (actor.role !== "artist" || actor.userId !== artistId) return fail(state, "You can only edit your own calendar.");
  const artist = artistOf(state, artistId);
  if (!artist || artist.verificationStatus !== "approved") return fail(state, "Only an approved artist can hold a private time.");
  const start = clock(hold.start);
  const end = clock(hold.end);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(hold.date) || hold.date < DEMO_TODAY) return fail(state, "Choose a current or future date.");
  if (!start || !end || start >= end) return fail(state, "The end of a held time has to be after the start.");
  const next: CalendarHold = { id: uid("hold"), date: hold.date, start, end };
  return {
    state: {
      ...state,
      artists: state.artists.map((item) => item.id === artistId ? { ...item, calendarHolds: [...(item.calendarHolds ?? []), next] } : item),
    },
    id: next.id,
  };
}

export function removeCalendarHold(state: DemoState, artistId: string, holdId: string, actor: Actor): Result {
  if (actor.role !== "artist" || actor.userId !== artistId) return fail(state, "You can only edit your own calendar.");
  const artist = artistOf(state, artistId);
  if (!artist?.calendarHolds?.some((hold) => hold.id === holdId)) return fail(state, "That held time was not found.");
  return {
    state: {
      ...state,
      artists: state.artists.map((item) => item.id === artistId ? { ...item, calendarHolds: (item.calendarHolds ?? []).filter((hold) => hold.id !== holdId) } : item),
    },
  };
}

export function updateCustomer(state: DemoState, customerId: string, patch: Partial<Pick<Customer, "name" | "phone" | "photo" | "borough" | "neighborhood" | "bio" | "socials">>, actor: Actor): Result {
  if (actor.role !== "customer" || actor.userId !== customerId) return fail(state, "You can only edit your own profile.");
  const customer = state.customers.find((item) => item.id === customerId);
  if (!customer) return fail(state, "Customer not found.");
  const next = { ...customer, ...patch };
  if (next.name.trim().length < 2) return fail(state, "Enter your name.");
  if (!BOROUGHS.includes(next.borough as (typeof BOROUGHS)[number])) return fail(state, "Choose a New York borough.");
  const socials = socialsFor(next.socials);
  const socialError = socialsError(socials);
  if (socialError) return fail(state, socialError);
  return {
    state: {
      ...state,
      customers: state.customers.map((item) => (item.id === customerId ? { ...next, name: next.name.trim(), bio: next.bio.trim(), socials } : item)),
    },
  };
}

export function toggleFavorite(state: DemoState, customerId: string, artistId: string, actor: Actor): Result {
  if (actor.role !== "customer" || actor.userId !== customerId) return fail(state, "Sign in as a customer to save artists.");
  if (!artistOf(state, artistId)) return fail(state, "Artist not found.");
  const current = state.favorites[customerId] ?? [];
  const next = current.includes(artistId) ? current.filter((id) => id !== artistId) : [...current, artistId];
  return { state: { ...state, favorites: { ...state.favorites, [customerId]: next } } };
}

export function ensureConversation(state: DemoState, customerId: string, artistId: string) {
  const existing = state.conversations.find((item) => item.customerId === customerId && item.artistId === artistId);
  if (existing) return { state, conversationId: existing.id };
  const conversationId = uid("conv");
  return {
    state: {
      ...state,
      conversations: [{ id: conversationId, customerId, artistId, messages: [], updatedAt: new Date().toISOString() }, ...state.conversations],
    },
    conversationId,
  };
}

function sendOnto(state: DemoState, conversationId: string, message: ChatMessage) {
  return {
    ...state,
    conversations: state.conversations.map((conversation) =>
      conversation.id === conversationId
        ? { ...conversation, messages: [...conversation.messages, message], updatedAt: message.createdAt }
        : conversation,
    ),
  };
}

export function sendMessage(state: DemoState, conversationId: string, body: string, attachment: { name: string; url: string } | null, actor: Actor, now: string): Result {
  const conversation = state.conversations.find((item) => item.id === conversationId);
  if (!conversation) return fail(state, "Conversation not found.");
  const customerSide = actor.role === "customer" && actor.userId === conversation.customerId;
  const artistSide = actor.role === "artist" && actor.userId === conversation.artistId;
  if (!customerSide && !artistSide) return fail(state, "You are not part of this conversation.");
  const text = body.trim();
  if (!text && !attachment) return fail(state, "Write a message or attach an image.");
  if (text.length > 2000) return fail(state, "Keep the message under 2,000 characters.");
  const senderRole = customerSide ? "customer" : "artist";
  const message: ChatMessage = {
    id: uid("msg"),
    senderRole,
    senderId: actor.userId,
    body: text,
    createdAt: now,
    attachment: attachment ?? undefined,
  };
  const recipientId = customerSide ? conversation.artistId : conversation.customerId;
  const recipientRole = customerSide ? "artist" : "customer";
  return {
    state: {
      ...sendOnto(state, conversationId, message),
      notifications: [
        {
          id: uid("nt"),
          userId: recipientId,
          role: recipientRole,
          title: "New message",
          body: text || "Sent an image.",
          href: messagePath(recipientRole, conversationId),
          read: false,
          createdAt: now,
          kind: "message",
        },
        ...state.notifications,
      ],
    },
  };
}

export function sendDepositLink(state: DemoState, conversationId: string, bookingId: string, actor: Actor, now: string): Result {
  if (actor.role !== "artist") return fail(state, "Only artists can send a deposit link.");
  const conversation = state.conversations.find((item) => item.id === conversationId);
  if (!conversation || conversation.artistId !== actor.userId) return fail(state, "This conversation does not belong to you.");
  const booking = state.bookings.find((item) => item.id === bookingId);
  if (!booking) return fail(state, "Booking not found.");
  if (booking.artistId !== actor.userId || booking.customerId !== conversation.customerId) {
    return fail(state, "This booking is not in this conversation.");
  }
  if (booking.status !== "awaiting_deposit" || booking.quote == null || booking.deposit == null) {
    return fail(state, "Send a quote and wait for the customer to confirm before requesting the deposit.");
  }

  const message: ChatMessage = {
    id: uid("msg"),
    senderRole: "artist",
    senderId: actor.userId,
    body: `Deposit link for ${booking.serviceName}: ${moneyLabel(booking.deposit)} due to reserve ${booking.appointmentDate} at ${booking.appointmentTime}.`,
    depositBookingId: booking.id,
    createdAt: now,
  };
  const next = sendOnto(state, conversationId, message);
  return {
    state: {
      ...next,
      notifications: [
        {
          id: uid("nt"),
          userId: conversation.customerId,
          role: "customer",
          title: "Deposit link from the artist",
          body: `${booking.serviceName} · ${moneyLabel(booking.deposit)} deposit`,
          href: `/customer/messages?thread=${conversationId}`,
          read: false,
          createdAt: now,
          kind: "payment",
        },
        ...state.notifications,
      ],
    },
  };
}

function moneyLabel(amount: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(amount);
}

export function markNotificationRead(state: DemoState, id: string, actor: Actor): Result {
  return {
    state: {
      ...state,
      notifications: state.notifications.map((item) => (item.id === id && item.userId === actor.userId ? { ...item, read: true } : item)),
    },
  };
}

export function markAllRead(state: DemoState, actor: Actor): Result {
  return {
    state: {
      ...state,
      notifications: state.notifications.map((item) => (item.userId === actor.userId ? { ...item, read: true } : item)),
    },
  };
}

export function setVerification(state: DemoState, artistId: string, status: Artist["verificationStatus"], note: string, actor: Actor, now: string): Result {
  if (actor.role !== "admin") return fail(state, "Only an administrator can change verification.");
  const artist = artistOf(state, artistId);
  if (!artist) return fail(state, "Artist not found.");
  const allowed =
    (status === "approved" && ["pending", "rejected", "suspended"].includes(artist.verificationStatus)) ||
    (status === "rejected" && artist.verificationStatus === "pending") ||
    (status === "suspended" && artist.verificationStatus === "approved") ||
    (status === "approved" && artist.verificationStatus === "suspended");
  if (!allowed && status !== artist.verificationStatus) {
    if (!(status === "approved" && artist.verificationStatus !== "approved")) {
      return fail(state, "That verification change is not allowed.");
    }
  }
  if (status === "rejected" && artist.verificationStatus !== "pending") return fail(state, "Only a pending application can be rejected.");
  if (status === "suspended" && artist.verificationStatus !== "approved") return fail(state, "Only an approved artist can be suspended.");
  if (status === "pending") return fail(state, "Applications cannot be moved back to pending.");
  const verificationNote = note.trim() || artist.verificationNote;
  return {
    state: deriveState({
      ...state,
      artists: state.artists.map((item) => (item.id === artistId ? { ...item, verificationStatus: status, verificationNote, featured: status === "approved" ? item.featured : false } : item)),
      notifications: [
        {
          id: uid("nt"),
          userId: artistId,
          role: "artist",
          title: "Verification updated",
          body: `Your profile is now ${status}. ${verificationNote}`,
          href: "/artist/profile",
          read: false,
          createdAt: now,
          kind: "verification",
        },
        ...state.notifications,
      ],
      activity: [{ id: uid("act"), userId: actor.userId, role: "admin", text: `Set ${artist.name} to ${status}.`, createdAt: now }, ...state.activity],
    }),
  };
}

export function setCustomerStatus(state: DemoState, customerId: string, status: Customer["status"], actor: Actor, now: string): Result {
  if (actor.role !== "admin") return fail(state, "Only an administrator can change customer access.");
  const customer = state.customers.find((item) => item.id === customerId);
  if (!customer) return fail(state, "Customer not found.");
  if (customer.status === status) return { state };
  return {
    state: {
      ...state,
      customers: state.customers.map((item) => (item.id === customerId ? { ...item, status } : item)),
      activity: [{ id: uid("act"), userId: actor.userId, role: "admin", text: `${status === "suspended" ? "Suspended" : "Reactivated"} ${customer.name}.`, createdAt: now }, ...state.activity],
    },
  };
}

export interface ReviewDraft {
  bookingId?: string;
  artistId?: string;
  rating: number;
  title: string;
  body: string;
}

export function submitArtistReview(state: DemoState, draft: ReviewDraft, actor: Actor, now: string): Result {
  if (actor.role !== "customer") return fail(state, "Sign in as a customer to review an artist.");
  const customer = state.customers.find((item) => item.id === actor.userId);
  if (!customer || customer.status !== "active") return fail(state, "This customer account cannot leave reviews.");
  if (!Number.isInteger(draft.rating) || draft.rating < 1 || draft.rating > 5) return fail(state, "Choose a rating from 1 to 5.");
  const title = draft.title.trim();
  const body = draft.body.trim();
  if (title.length < 3 || title.length > 80) return fail(state, "Give the review a title between 3 and 80 characters.");
  if (body.length < 20 || body.length > 600) return fail(state, "Write at least a sentence about the sitting, up to 600 characters.");

  let artist = draft.artistId ? artistOf(state, draft.artistId) : null;
  let existing: Review | undefined;
  let bookingId: string | undefined;
  if (draft.bookingId) {
    const booking = state.bookings.find((item) => item.id === draft.bookingId);
    if (!booking || booking.customerId !== customer.id) return fail(state, "That visit is not on this account.");
    artist = artistOf(state, booking.artistId);
    if (booking.status !== "completed") return fail(state, "You can review an artist after the sitting is completed.");
    existing = state.reviews.find((review) => review.bookingId === booking.id);
    bookingId = booking.id;
  } else if (artist) {
    existing = state.reviews.find((review) => review.customerId === customer.id && review.artistId === artist!.id && !review.bookingId);
  } else {
    return fail(state, "Artist not found.");
  }
  if (!artist) return fail(state, "Artist not found.");
  if (existing && existing.customerId !== customer.id) return fail(state, "This visit already has a review.");
  if (existing?.status === "removed") return fail(state, "An administrator removed this review.");

  const review: Review = existing
    ? { ...existing, rating: draft.rating, title, body }
    : {
        id: uid("rev"),
        artistId: artist.id,
        customerId: customer.id,
        bookingId,
        rating: draft.rating,
        title,
        body,
        createdAt: now,
        status: "published",
      };
  const reviews = existing
    ? state.reviews.map((item) => (item.id === existing.id ? review : item))
    : [review, ...state.reviews];

  return {
    state: deriveState({
      ...state,
      reviews,
      notifications: [
        {
          id: uid("nt"),
          userId: artist.id,
          role: "artist",
          title: existing ? `${customer.name} updated a review` : `New review from ${customer.name}`,
          body: `${draft.rating} stars · ${title}`,
          href: bookingId ? bookingPath("artist", bookingId) : `/artists/${artist.slug}`,
          read: false,
          createdAt: now,
          kind: "system",
        },
        ...state.notifications,
      ],
      activity: [
        {
          id: uid("act"),
          userId: customer.id,
          role: "customer",
          text: `${existing ? "Updated" : "Published"} a review of ${artist.name}.`,
          createdAt: now,
        },
        {
          id: uid("act"),
          userId: artist.id,
          role: "artist",
          text: `${customer.name} ${existing ? "updated" : "published"} a ${draft.rating}-star review.`,
          createdAt: now,
        },
        ...state.activity,
      ],
    }),
    id: review.id,
  };
}

export function setReviewStatus(state: DemoState, reviewId: string, status: DemoState["reviews"][number]["status"], actor: Actor): Result {
  if (actor.role !== "admin") return fail(state, "Only an administrator can moderate reviews.");
  if (!state.reviews.some((review) => review.id === reviewId)) return fail(state, "Review not found.");
  return {
    state: deriveState({
      ...state,
      reviews: state.reviews.map((review) => (review.id === reviewId ? { ...review, status } : review)),
    }),
  };
}

export function submitArtistReport(state: DemoState, artistId: string, reason: string, actor: Actor, now: string): Result {
  if (actor.role !== "customer") return fail(state, "Sign in as a customer to report an artist.");
  const customer = state.customers.find((item) => item.id === actor.userId);
  if (!customer || customer.status !== "active") return fail(state, "This customer account cannot send reports.");
  const artist = artistOf(state, artistId);
  if (!artist) return fail(state, "Artist not found.");
  const text = reason.trim();
  if (text.length < 20 || text.length > 500) return fail(state, "Describe what happened in at least a sentence, up to 500 characters.");
  const alreadyOpen = state.reports.some((report) => report.type === "account" && report.targetId === artist.id && report.reporterId === customer.id && report.status === "open");
  if (alreadyOpen) return fail(state, "You already have an open report for this artist.");
  const report: Report = {
    id: uid("rpt"),
    type: "account",
    targetId: artist.id,
    targetLabel: artist.name,
    reporterId: customer.id,
    reason: text,
    status: "open",
    createdAt: now,
  };
  return {
    state: {
      ...state,
      reports: [report, ...state.reports],
      notifications: [
        {
          id: uid("nt"),
          userId: ADMIN_ID,
          role: "admin",
          title: `Artist report: ${artist.name}`,
          body: `${customer.name} asked an administrator to review this artist.`,
          href: "/admin/marketplace",
          read: false,
          createdAt: now,
          kind: "system",
        },
        ...state.notifications,
      ],
      activity: [
        { id: uid("act"), userId: customer.id, role: "customer", text: `Reported ${artist.name} to the administrators.`, createdAt: now },
        { id: uid("act"), userId: ADMIN_ID, role: "admin", text: `${customer.name} reported ${artist.name}.`, createdAt: now },
        ...state.activity,
      ],
    },
    id: report.id,
  };
}

export function setReportStatus(state: DemoState, reportId: string, status: DemoState["reports"][number]["status"], actor: Actor, now: string): Result {
  if (actor.role !== "admin") return fail(state, "Only an administrator can review reports.");
  const report = state.reports.find((item) => item.id === reportId);
  if (!report) return fail(state, "Report not found.");
  if (report.status !== "open") return fail(state, "This report has already been closed.");
  const verb = status === "dismissed" ? "Dismissed" : "Reviewed";
  return {
    state: {
      ...state,
      reports: state.reports.map((item) => (item.id === reportId ? { ...item, status } : item)),
      activity: [{ id: uid("act"), userId: actor.userId, role: "admin", text: `${verb} the report about ${report.targetLabel}.`, createdAt: now }, ...state.activity],
    },
  };
}

export function suspendReportedArtist(state: DemoState, reportId: string, actor: Actor, now: string): Result {
  if (actor.role !== "admin") return fail(state, "Only an administrator can act on a report.");
  const report = state.reports.find((item) => item.id === reportId);
  if (!report) return fail(state, "Report not found.");
  if (report.status !== "open") return fail(state, "This report has already been closed.");
  if (report.type !== "account") return fail(state, "Only an artist report can suspend an account.");
  const suspended = setVerification(state, report.targetId, "suspended", "Suspended while a customer report is reviewed.", actor, now);
  if (suspended.error) return suspended;
  return {
    state: {
      ...suspended.state,
      reports: suspended.state.reports.map((item) => (item.id === report.id ? { ...item, status: "reviewed" } : item)),
      activity: [{ id: uid("act"), userId: actor.userId, role: "admin", text: `Suspended ${report.targetLabel} after a customer report.`, createdAt: now }, ...suspended.state.activity],
    },
  };
}

export function toggleFeatured(state: DemoState, artistId: string, actor: Actor): Result {
  if (actor.role !== "admin") return fail(state, "Only an administrator can feature artists.");
  const artist = artistOf(state, artistId);
  if (!artist) return fail(state, "Artist not found.");
  if (artist.verificationStatus !== "approved") return fail(state, "Approve the artist before featuring them.");
  return {
    state: {
      ...state,
      artists: state.artists.map((item) => (item.id === artistId ? { ...item, featured: !item.featured } : item)),
    },
  };
}

function slugify(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface ArtistApplication {
  name: string;
  email: string;
  phone: string;
  instagram: string;
  photo: string;
  borough: string;
  neighborhood: string;
  studioName: string;
  studioAddress: string;
  yearsExperience: number;
  startingPrice: number;
  styleIds: string[];
  specialties: string[];
  bio: string;
  licenseNumber: string;
  studioPermit: string;
  bloodbornePathogenDate: string;
  licenseExpiresOn: string;
  licenseDocument: string;
  notes: string;
}

function applicationCalendar(closed: number[]) {
  return Array.from({ length: 120 }, (_, index) => {
    const date = addDays(DEMO_TODAY, index);
    const closedDay = closed.includes(weekdayIndex(date));
    return { date, status: closedDay ? ("blocked" as const) : ("open" as const) };
  });
}

export function submitArtistApplication(state: DemoState, input: ArtistApplication, now: string): Result {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const phone = input.phone.trim();
  const neighborhood = input.neighborhood.trim();
  const studioName = input.studioName.trim();
  const studioAddress = input.studioAddress.trim();
  const bio = input.bio.trim();
  const licenseNumber = input.licenseNumber.trim();
  const studioPermit = input.studioPermit.trim();
  const notes = input.notes.trim();
  const years = Math.round(input.yearsExperience);
  const startingPrice = Math.round(input.startingPrice);
  const styleIds = [...new Set(input.styleIds)];
  const specialties = input.specialties.map((item) => item.trim()).filter(Boolean);

  if (name.length < 2) return fail(state, "Enter your name.");
  if (!EMAIL_PATTERN.test(email)) return fail(state, "Enter a valid email address.");
  if (state.artists.some((artist) => artist.email.toLowerCase() === email)) return fail(state, "An application already uses that email.");
  if (phone.replace(/\D/g, "").length < 10) return fail(state, "Enter a phone number.");
  if (!BOROUGHS.includes(input.borough as (typeof BOROUGHS)[number])) return fail(state, "Choose a New York borough.");
  if (neighborhood.length < 2) return fail(state, "Enter your neighborhood.");
  if (studioName.length < 2) return fail(state, "Enter the studio name.");
  if (studioAddress.length < 8) return fail(state, "Enter the studio address.");
  if (!Number.isFinite(years) || years < 0 || years > 60) return fail(state, "Enter years of experience between 0 and 60.");
  if (!Number.isFinite(startingPrice) || startingPrice <= 0) return fail(state, "Enter a starting price greater than zero.");
  if (!styleIds.length || styleIds.some((id) => !state.styles.some((style) => style.id === id))) {
    return fail(state, "Choose at least one style you tattoo.");
  }
  if (!specialties.length || specialties.length > 6) return fail(state, "List between one and six specialties.");
  if (bio.length < 40) return fail(state, "Describe your work in at least a sentence or two.");
  if (licenseNumber.length < 4) return fail(state, "Enter your tattoo license number.");
  if (studioPermit.length < 2) return fail(state, "Enter the studio permit.");
  if (!DATE_PATTERN.test(input.bloodbornePathogenDate) || input.bloodbornePathogenDate > DEMO_TODAY) {
    return fail(state, "Enter a bloodborne pathogen training date that has already passed.");
  }
  if (!DATE_PATTERN.test(input.licenseExpiresOn) || input.licenseExpiresOn < DEMO_TODAY) {
    return fail(state, "Enter a license expiration that is still current.");
  }
  if (!input.licenseDocument.startsWith("data:image/")) {
    return fail(state, "Upload a photo or scan of your tattoo license.");
  }
  if (input.photo && !input.photo.startsWith("data:image/") && !input.photo.startsWith("https://")) {
    return fail(state, "Use a portrait image.");
  }

  const baseSlug = slugify(name);
  if (!baseSlug) return fail(state, "Enter your name.");
  let slug = baseSlug;
  let suffix = 2;
  while (state.artists.some((artist) => artist.slug === slug)) {
    slug = `${baseSlug}-${suffix}`;
    suffix += 1;
  }

  const id = uid("artist");
  const closed = [0, 1];
  const instagram = input.instagram.trim();
  const handle = instagram ? (instagram.startsWith("@") ? instagram : `@${instagram}`) : "";
  const artist: Artist = {
    id,
    slug,
    name,
    email,
    phone,
    photo: input.photo,
    bio,
    borough: input.borough,
    neighborhood,
    studioName,
    studioAddress,
    yearsExperience: years,
    styleIds,
    specialties,
    startingPrice,
    rating: 0,
    reviewCount: 0,
    featured: false,
    verificationStatus: "pending",
    verificationNote: "Application submitted. License and studio permit are waiting on review.",
    license: {
      licenseNumber,
      licenseType: "NYC Tattoo Artist License",
      issuedBy: "New York City Department of Health",
      expiresOn: input.licenseExpiresOn,
      bloodbornePathogenDate: input.bloodbornePathogenDate,
      studioPermit,
      notes: notes || "Submitted from the public artist application.",
      document: input.licenseDocument,
    },
    workingHours: [0, 1, 2, 3, 4, 5, 6].map((day) => ({
      day,
      closed: closed.includes(day),
      open: "11:00",
      close: "19:00",
    })),
    availability: applicationCalendar(closed),
    joinedAt: now.slice(0, 10),
    instagram: handle,
    socials: socialsFor({ instagram: handle }),
    shopIds: [],
    cancellation: cancellationPolicyFor(undefined),
  };

  return {
    id,
    state: deriveState({
      ...state,
      artists: [...state.artists, artist],
      notifications: [
        {
          id: uid("nt"),
          userId: ADMIN_ID,
          role: "admin",
          title: "Artist application waiting",
          body: `${name} applied from ${neighborhood}. The profile stays hidden until you approve it.`,
          href: `/admin/artists/detail?id=${id}`,
          read: false,
          createdAt: now,
          kind: "verification",
        },
        ...state.notifications,
      ],
      activity: [
        { id: uid("act"), userId: ADMIN_ID, role: "admin", text: `${name} submitted an artist application.`, createdAt: now },
        ...state.activity,
      ],
    }),
  };
}

export interface StudioApplication {
  name: string;
  email: string;
  phone: string;
  website: string;
  photo: string;
  borough: string;
  neighborhood: string;
  address: string;
  bio: string;
  representativeName: string;
  representativeRole: string;
  studioPermit: string;
  permitDocument: string;
  artistsCount: number;
  openingDate: string;
  instagram: string;
}

export function submitStudioApplication(state: DemoState, input: StudioApplication, now: string): Result {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const address = input.address.trim();
  const neighborhood = input.neighborhood.trim();
  const representative = input.representativeName.trim();
  const permit = input.studioPermit.trim();

  if (name.length < 2) return fail(state, "Enter the studio name.");
  if (!EMAIL_PATTERN.test(email)) return fail(state, "Enter a valid studio email address.");
  if (state.shops.some((shop) => shop.email.toLowerCase() === email)) return fail(state, "An application or account already uses that email.");
  if (input.phone.replace(/\D/g, "").length < 10) return fail(state, "Enter a studio phone number.");
  if (!BOROUGHS.includes(input.borough as (typeof BOROUGHS)[number])) return fail(state, "Choose a New York borough.");
  if (neighborhood.length < 2) return fail(state, "Enter the neighborhood.");
  if (address.length < 8) return fail(state, "Enter the full studio address.");
  if (representative.length < 2) return fail(state, "Enter the representative's name.");
  if (input.representativeRole.trim().length < 2) return fail(state, "Enter the representative's role.");
  if (input.bio.trim().length < 40) return fail(state, "Describe the studio in at least a sentence or two.");
  if (permit.length < 2) return fail(state, "Enter the studio permit number.");
  if (!input.permitDocument.startsWith("data:image/")) return fail(state, "Upload a photo or scan of the studio permit.");
  if (!Number.isFinite(input.artistsCount) || input.artistsCount < 1 || input.artistsCount > 100) {
    return fail(state, "Enter the number of artists between 1 and 100.");
  }
  if (input.openingDate && !DATE_PATTERN.test(input.openingDate)) return fail(state, "Enter a valid opening date.");

  const baseSlug = slugify(name);
  let slug = baseSlug;
  let suffix = 2;
  while (state.shops.some((shop) => shop.slug === slug)) {
    slug = `${baseSlug}-${suffix}`;
    suffix += 1;
  }
  const id = uid("shop");
  const shop: TattooShop = {
    id,
    name,
    slug,
    email,
    phone: input.phone.trim(),
    photo: input.photo,
    bio: input.bio.trim(),
    borough: input.borough,
    neighborhood,
    address,
    website: input.website.trim(),
    status: "active",
    applicationStatus: "pending",
    applicationNote: `Submitted by ${representative}, ${input.representativeRole.trim()}. Permit ${permit}. ${input.artistsCount} artist${input.artistsCount === 1 ? "" : "s"}.${input.openingDate ? ` Opening date ${input.openingDate}.` : ""} Instagram ${input.instagram.trim() || "not provided"}.`,
    joinedAt: now.slice(0, 10),
  };

  return {
    id,
    state: deriveState({
      ...state,
      shops: [...state.shops, shop],
      notifications: [
        {
          id: uid("nt"),
          userId: ADMIN_ID,
          role: "admin",
          title: "Studio application waiting",
          body: `${name} submitted a shop application from ${neighborhood}.`,
          href: "/admin/marketplace",
          read: false,
          createdAt: now,
          kind: "verification",
        },
        ...state.notifications,
      ],
      activity: [
        { id: uid("act"), userId: ADMIN_ID, role: "admin", text: `${name} submitted a studio application.`, createdAt: now },
        ...state.activity,
      ],
    }),
  };
}

export function saveStyle(state: DemoState, input: TattooStyle, actor: Actor): Result {
  if (actor.role !== "admin") return fail(state, "Only an administrator can edit styles.");
  const name = input.name.trim();
  if (name.length < 2 || input.description.trim().length < 8) return fail(state, "Add a style name and description.");
  const slug = slugify(input.slug || name);
  const id = input.id || slug;
  if (state.styles.some((style) => style.id !== id && (style.slug === slug || style.name.toLowerCase() === name.toLowerCase()))) {
    return fail(state, "A style with that name already exists.");
  }
  const about = input.about?.trim();
  const style: TattooStyle = { id, name, slug, description: input.description.trim(), image: input.image || state.styles[0]?.image || "", ...(about ? { about } : {}) };
  const exists = state.styles.some((item) => item.id === id);
  return { state: { ...state, styles: exists ? state.styles.map((item) => (item.id === id ? style : item)) : [...state.styles, style] }, id };
}

export function deleteStyle(state: DemoState, id: string, actor: Actor): Result {
  if (actor.role !== "admin") return fail(state, "Only an administrator can edit styles.");
  if (state.artists.some((artist) => artist.styleIds.includes(id)) || state.services.some((service) => service.styleIds.includes(id))) {
    return fail(state, "That style is still used by an artist or service.");
  }
  return { state: { ...state, styles: state.styles.filter((style) => style.id !== id) } };
}

export function saveCategory(state: DemoState, input: Category, actor: Actor): Result {
  if (actor.role !== "admin") return fail(state, "Only an administrator can edit categories.");
  const name = input.name.trim();
  if (name.length < 2) return fail(state, "Enter a category name.");
  const id = input.id || slugify(name);
  if (state.categories.some((category) => category.id !== id && category.name.toLowerCase() === name.toLowerCase())) {
    return fail(state, "That category already exists.");
  }
  const category = { id, name, description: input.description.trim() };
  const exists = state.categories.some((item) => item.id === id);
  return { state: { ...state, categories: exists ? state.categories.map((item) => (item.id === id ? category : item)) : [...state.categories, category] }, id };
}

export function deleteCategory(state: DemoState, id: string, actor: Actor): Result {
  if (actor.role !== "admin") return fail(state, "Only an administrator can edit categories.");
  const category = state.categories.find((item) => item.id === id);
  if (!category) return fail(state, "Category not found.");
  if (state.portfolio.some((item) => item.category === category.name)) return fail(state, "Portfolio pieces still use that category.");
  return { state: { ...state, categories: state.categories.filter((item) => item.id !== id) } };
}

export function updateShopProfile(
  state: DemoState,
  shopId: string,
  patch: Partial<Pick<TattooShop, "name" | "phone" | "photo" | "bio" | "borough" | "neighborhood" | "address" | "website">>,
  actor: Actor,
): Result {
  if (actor.role !== "shop" || actor.userId !== shopId) return fail(state, "Only the shop account can edit this profile.");
  const shop = state.shops.find((item) => item.id === shopId);
  if (!shop) return fail(state, "Shop not found.");
  const next = { ...shop, ...patch };
  if (next.name.trim().length < 2 || next.address.trim().length < 5 || !next.neighborhood.trim()) {
    return fail(state, "Enter a shop name, neighborhood, and address.");
  }
  return {
    state: {
      ...state,
      shops: state.shops.map((item) => item.id === shopId
        ? { ...next, name: next.name.trim(), address: next.address.trim(), neighborhood: next.neighborhood.trim(), website: next.website.trim() }
        : item),
    },
  };
}

export interface HireDraft {
  artistId: string;
  roleTitle: string;
  message: string;
  startDate: string;
}

export function sendHireRequest(state: DemoState, draft: HireDraft, actor: Actor, now: string): Result {
  if (actor.role !== "shop") return fail(state, "Only shop accounts can send hire requests.");
  const shop = state.shops.find((item) => item.id === actor.userId);
  if (!shop || shop.status !== "active") return fail(state, "This shop account cannot send hire requests.");
  const artist = state.artists.find((item) => item.id === draft.artistId);
  if (!artist || artist.verificationStatus !== "approved") {
    return fail(state, "You can only hire approved artists with a platform account.");
  }
  if (!draft.roleTitle.trim()) return fail(state, "Enter a role or position title.");
  if (!draft.message.trim()) return fail(state, "Add a message to the artist.");
  if (!DATE_PATTERN.test(draft.startDate) || draft.startDate < DEMO_TODAY) {
    return fail(state, "Choose a valid future start date.");
  }
  if (state.hireRequests.some((item) =>
    item.shopId === shop.id
    && item.artistId === artist.id
    && item.status === "pending",
  )) {
    return fail(state, "A hire request is already pending for this artist.");
  }

  const request: HireRequest = {
    id: uid("hire"),
    shopId: shop.id,
    artistId: artist.id,
    roleTitle: draft.roleTitle.trim(),
    message: draft.message.trim(),
    startDate: draft.startDate,
    status: "pending",
    createdAt: now,
    updatedAt: now,
  };
  return {
    state: {
      ...state,
      hireRequests: [request, ...state.hireRequests],
      notifications: [
        {
          id: uid("nt"),
          userId: artist.id,
          role: "artist",
          title: `Hire request from ${shop.name}`,
          body: `${draft.roleTitle.trim()} · starting ${draft.startDate}`,
          href: "/artist/hiring",
          read: false,
          createdAt: now,
          kind: "system",
        },
        ...state.notifications,
      ],
      activity: [
        { id: uid("act"), userId: shop.id, role: "shop", text: `Sent a hire request to ${artist.name}.`, createdAt: now },
        ...state.activity,
      ],
    },
    id: request.id,
  };
}

export function respondToHireRequest(
  state: DemoState,
  requestId: string,
  response: "accepted" | "declined",
  actor: Actor,
  now: string,
): Result {
  if (actor.role !== "artist") return fail(state, "Only artists can respond to hire requests.");
  const request = state.hireRequests.find((item) => item.id === requestId);
  if (!request) return fail(state, "Hire request not found.");
  if (request.artistId !== actor.userId) return fail(state, "This hire request is not for your artist account.");
  if (request.status !== "pending") return fail(state, "This hire request has already been resolved.");
  const shop = state.shops.find((item) => item.id === request.shopId);
  if (!shop) return fail(state, "Shop not found.");
  const updated: HireRequest = { ...request, status: response, updatedAt: now };
  const artists = state.artists.map((artist) => {
    if (artist.id !== request.artistId || response !== "accepted") return artist;
    const shopIds = [...new Set([...(artist.shopIds ?? []), shop.id])];
    return { ...artist, shopIds };
  });
  return {
    state: {
      ...state,
      artists,
      hireRequests: state.hireRequests.map((item) => item.id === requestId ? updated : item),
      notifications: [
        {
          id: uid("nt"),
          userId: shop.id,
          role: "shop",
          title: response === "accepted" ? "Artist accepted your hire request" : "Artist declined your hire request",
          body: `${state.artists.find((artist) => artist.id === request.artistId)?.name ?? "The artist"} ${response} the ${request.roleTitle} request.`,
          href: "/shop/hiring",
          read: false,
          createdAt: now,
          kind: "system",
        },
        ...state.notifications,
      ],
      activity: [
        {
          id: uid("act"),
          userId: request.artistId,
          role: "artist",
          text: `${response === "accepted" ? "Accepted" : "Declined"} a hire request from ${shop.name}.`,
          createdAt: now,
        },
        ...state.activity,
      ],
    },
  };
}

export function updateSettings(state: DemoState, patch: Partial<PlatformSettings>, actor: Actor): Result {
  if (actor.role !== "admin") return fail(state, "Only an administrator can change platform settings.");
  const next = { ...state.settings, ...patch };
  if (!Number.isFinite(next.commissionPercent) || next.commissionPercent < 0 || next.commissionPercent > 40) {
    return fail(state, "Commission must be between 0 and 40 percent.");
  }
  if (!next.platformName.trim() || !next.bookingPolicy.trim() || !next.cancellationPolicy.trim()) {
    return fail(state, "Name and policies cannot be empty.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next.supportEmail)) return fail(state, "Enter a valid support email.");
  return {
    state: {
      ...state,
      settings: {
        ...next,
        commissionPercent: Math.round(next.commissionPercent),
        platformName: next.platformName.trim(),
        supportEmail: next.supportEmail.trim(),
        tagline: next.tagline.trim(),
        city: next.city.trim(),
      },
    },
  };
}

export interface SocialPostDraft {
  image: string;
  mediaType?: "image" | "video";
  videoId?: string;
  caption: string;
  placement: string;
  hashtags: string[];
  artistName: string;
  taggedArtistIds: string[];
}

export function createSocialPost(state: DemoState, draft: SocialPostDraft, actor: Actor, now: string): Result {
  if (actor.role !== "customer" && actor.role !== "artist" && actor.role !== "shop") return fail(state, "Sign in with a customer, artist, or shop account to publish.");
  if (draft.mediaType === "video" ? !draft.videoId : !draft.image) return fail(state, "Choose a photo or Flash video for the post.");
  const caption = draft.caption.trim();
  if (!caption) return fail(state, "Add a caption.");
  if (actor.role === "customer" && !draft.placement.trim()) return fail(state, "Choose the tattoo placement.");

  let customerId: string | undefined;
  let artistId: string | undefined;
  if (actor.role === "customer") {
    const customer = state.customers.find((item) => item.id === actor.userId);
    if (!customer || customer.status !== "active") return fail(state, "This customer account cannot publish posts.");
    customerId = customer.id;
    const artistName = draft.artistName.trim();
    artistId = artistName
      ? state.artists.find((item) => item.name.toLowerCase() === artistName.toLowerCase())?.id
      : undefined;
  } else if (actor.role === "artist") {
    const artist = state.artists.find((item) => item.id === actor.userId);
    if (!artist || artist.verificationStatus !== "approved") return fail(state, "Only approved artists can publish community posts.");
  } else {
    const shop = state.shops.find((item) => item.id === actor.userId);
    if (!shop || shop.status !== "active") return fail(state, "Only an active shop can publish community posts.");
  }

  const taggedArtistIds = draft.taggedArtistIds
    .filter((id) => state.artists.some((artist) => artist.id === id && artist.verificationStatus === "approved"))
    .filter((id, index, ids) => ids.indexOf(id) === index && id !== actor.userId)
    .slice(0, 8);

  const hashtags = [
    ...draft.hashtags,
    ...parseHashtags(caption),
  ]
    .map(normalizeHashtag)
    .filter(Boolean)
    .filter((tag, index, tags) => tags.indexOf(tag) === index)
    .slice(0, 12);

  const post: SocialPost = {
    id: uid("post"),
    authorRole: actor.role,
    authorId: actor.userId,
    customerId,
    artistId,
    taggedArtistIds,
    image: draft.image,
    mediaType: draft.mediaType ?? "image",
    videoId: draft.mediaType === "video" ? draft.videoId : undefined,
    caption,
    placement: draft.placement,
    hashtags,
    likes: [],
    comments: [],
    createdAt: now,
    status: "published",
  };

  return {
    state: {
      ...state,
      posts: [post, ...(Array.isArray(state.posts) ? state.posts : [])],
      activity: [
        {
          id: uid("act"),
          userId: actor.userId,
          role: actor.role,
          text: `Shared a new ${post.mediaType === "video" ? "Flash" : "community post"}${taggedArtistIds.length ? ` with ${taggedArtistIds.length} tagged artist${taggedArtistIds.length === 1 ? "" : "s"}` : ""}${hashtags.length ? ` tagged ${hashtags.slice(0, 3).map((tag) => `#${tag}`).join(" ")}` : ""}.`,
          createdAt: now,
        },
        ...state.activity,
      ],
    },
    id: post.id,
  };
}

function canEngageWithCommunity(state: DemoState, actor: Actor) {
  if (actor.role === "customer") {
    return state.customers.some((customer) => customer.id === actor.userId && customer.status === "active");
  }
  if (actor.role === "artist") return state.artists.some((artist) => artist.id === actor.userId);
  if (actor.role === "shop") {
    return state.shops.some((shop) => shop.id === actor.userId && shop.status === "active");
  }
  return actor.role === "admin" && actor.userId === ADMIN_ID;
}

export function togglePostLike(state: DemoState, postId: string, actor: Actor): Result {
  if (!canEngageWithCommunity(state, actor)) return fail(state, "Sign in with an active account to like posts.");
  const post = state.posts.find((item) => item.id === postId && item.status === "published");
  if (!post) return fail(state, "Post not found.");
  const likes = post.likes ?? [];
  const alreadyLiked = likes.some((like) => like.role === actor.role && like.userId === actor.userId);
  return {
    state: {
      ...state,
      posts: state.posts.map((item) => item.id === postId
        ? {
            ...item,
            likes: alreadyLiked
              ? likes.filter((like) => like.role !== actor.role || like.userId !== actor.userId)
              : [...likes, { role: actor.role, userId: actor.userId }],
          }
        : item),
    },
  };
}

export function addPostComment(state: DemoState, postId: string, body: string, actor: Actor, now: string): Result {
  if (!canEngageWithCommunity(state, actor)) return fail(state, "Sign in with an active account to comment.");
  const post = state.posts.find((item) => item.id === postId && item.status === "published");
  if (!post) return fail(state, "Post not found.");
  const commentBody = body.trim();
  if (!commentBody) return fail(state, "Write a comment before posting.");
  if (commentBody.length > 500) return fail(state, "Comments must be 500 characters or fewer.");
  const comment = {
    id: uid("comment"),
    role: actor.role,
    userId: actor.userId,
    body: commentBody,
    createdAt: now,
  };
  return {
    state: {
      ...state,
      posts: state.posts.map((item) => item.id === postId
        ? { ...item, comments: [...(item.comments ?? []), comment] }
        : item),
    },
  };
}

export function removeSocialPost(state: DemoState, postId: string, actor: Actor): Result {
  const post = state.posts.find((item) => item.id === postId);
  if (!post) return fail(state, "Post not found.");
  const ownsPost = post.authorRole
    ? post.authorId === actor.userId
    : (actor.role === "customer" && actor.userId === post.customerId);
  if (actor.role !== "admin" && !ownsPost) {
    return fail(state, "Only the post owner or an administrator can remove this post.");
  }
  return {
    state: {
      ...state,
      posts: state.posts.map((item) => item.id === postId ? { ...item, status: "removed" } : item),
    },
  };
}
