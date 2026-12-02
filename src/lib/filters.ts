import { DEMO_TODAY } from "@/lib/constants";
import { appointmentSlotsForDate, scheduleRules } from "@/lib/availability";
import { addDays } from "@/lib/format";
import type { Artist, Booking } from "@/lib/types";

export type PriceFilter = "any" | "under-200" | "200-350" | "350-500" | "500-plus";
export type AvailabilityFilter = "any" | "open-7" | "open-30";
export type ArtistSort = "relevance" | "rating" | "price-asc" | "price-desc";

export interface ArtistQuery {
  q?: string;
  style?: string;
  borough?: string;
  neighborhood?: string;
  specialty?: string;
  price?: PriceFilter;
  availability?: AvailabilityFilter;
  sort?: ArtistSort;
  includeUnlisted?: boolean;
  today?: string;
}

function matchesPrice(price: number, filter: PriceFilter) {
  if (filter === "under-200") return price < 200;
  if (filter === "200-350") return price >= 200 && price <= 350;
  if (filter === "350-500") return price > 350 && price <= 500;
  if (filter === "500-plus") return price > 500;
  return true;
}

function hasOpening(artist: Artist, today: string, days: number, bookings: Booking[]) {
  const end = addDays(today, days);
  return artist.availability.some(
    (day) =>
      day.date >= today &&
      day.date <= end &&
      appointmentSlotsForDate(artist, day.date, bookings, 90, today, scheduleRules(artist)).available.length > 0,
  );
}

export function filterArtists(artists: Artist[], query: ArtistQuery, bookings: Booking[] = []) {
  const today = query.today ?? DEMO_TODAY;
  const needle = query.q?.trim().toLowerCase() ?? "";
  const terms = needle
    .split(/[^a-z0-9]+/)
    .map((term) => term.replace(/^#+/, ""))
    .filter((term) => term.length > 0);
  const filtered = artists.filter((artist) => {
    if (!query.includeUnlisted && artist.verificationStatus !== "approved") return false;
    if (query.borough && artist.borough !== query.borough) return false;
    if (query.neighborhood && artist.neighborhood !== query.neighborhood) return false;
    if (query.style && !artist.styleIds.includes(query.style)) return false;
    if (query.specialty && !artist.specialties.includes(query.specialty)) return false;
    if (query.price && !matchesPrice(artist.startingPrice, query.price)) return false;
    if (query.availability === "open-7" && !hasOpening(artist, today, 7, bookings)) return false;
    if (query.availability === "open-30" && !hasOpening(artist, today, 30, bookings)) return false;
    if (!terms.length) return true;
    const haystack = [
      artist.name,
      artist.studioName,
      artist.neighborhood,
      artist.borough,
      artist.bio,
      artist.instagram,
      ...artist.styleIds,
      ...artist.specialties,
    ]
      .join(" ")
      .toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });

  const sort = query.sort ?? "relevance";
  return filtered.sort((a, b) => {
    if (sort === "rating") return b.rating - a.rating || b.reviewCount - a.reviewCount;
    if (sort === "price-asc") return a.startingPrice - b.startingPrice;
    if (sort === "price-desc") return b.startingPrice - a.startingPrice;
    return Number(b.featured) - Number(a.featured) || b.rating - a.rating || b.reviewCount - a.reviewCount;
  });
}
