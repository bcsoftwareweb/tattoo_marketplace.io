import { allows, SAVED_ART_KEY, SEARCH_HISTORY_KEY, type KeyValueStore, type StoredConsent } from "@/lib/consent";
import type { SearchTaste } from "@/lib/recommend";

function storeOrBrowser(store?: KeyValueStore): KeyValueStore | null {
  if (store) return store;
  if (typeof window === "undefined") return null;
  return window.localStorage;
}

export function readSavedArtwork(consent: StoredConsent | null, store?: KeyValueStore) {
  if (!allows("functional", consent)) return [];
  const raw = storeOrBrowser(store)?.getItem(SAVED_ART_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

export function writeSavedArtwork(ids: string[], consent: StoredConsent | null, store?: KeyValueStore) {
  if (!allows("functional", consent)) return false;
  const target = storeOrBrowser(store);
  if (!target) return false;
  target.setItem(SAVED_ART_KEY, JSON.stringify(ids.filter((id) => typeof id === "string")));
  return true;
}

export function readSearchHistory(consent: StoredConsent | null, store?: KeyValueStore): SearchTaste[] {
  if (!allows("functional", consent)) return [];
  const raw = storeOrBrowser(store)?.getItem(SEARCH_HISTORY_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const row = item as Partial<SearchTaste>;
      if (typeof row.query !== "string" || typeof row.styleId !== "string" || typeof row.borough !== "string" || typeof row.placement !== "string") return [];
      return [{ query: row.query, styleId: row.styleId, borough: row.borough, placement: row.placement }];
    }).slice(0, 8);
  } catch {
    return [];
  }
}

export function writeSearchHistory(items: SearchTaste[], consent: StoredConsent | null, store?: KeyValueStore) {
  if (!allows("functional", consent)) return false;
  const target = storeOrBrowser(store);
  if (!target) return false;
  target.setItem(SEARCH_HISTORY_KEY, JSON.stringify(items.slice(0, 8)));
  return true;
}
