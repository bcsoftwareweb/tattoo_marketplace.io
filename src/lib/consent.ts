export const CONSENT_VERSION = 1;
export const CONSENT_KEY = "blackline.consent.v1";
export const CONSENT_MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000;
export const OPEN_COOKIE_PREFERENCES = "blackline:open-cookie-preferences";

export const SAVED_ART_KEY = "blackline.saved-art.v1";
export const SEARCH_HISTORY_KEY = "blackline.searches.v1";

export interface ConsentChoices {
  functional: boolean;
  analytics: boolean;
  advertising: boolean;
}

export interface StoredConsent extends ConsentChoices {
  version: number;
  necessary: true;
  updatedAt: string;
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function openCookiePreferences() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(OPEN_COOKIE_PREFERENCES));
}

export function consentRecord(choices: ConsentChoices, now = new Date()): StoredConsent {
  return {
    version: CONSENT_VERSION,
    necessary: true,
    functional: choices.functional,
    analytics: choices.analytics,
    advertising: choices.advertising,
    updatedAt: now.toISOString(),
  };
}

export function readConsentRecord(raw: string | null, now = Date.now()): StoredConsent | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const record = parsed as Partial<StoredConsent>;
    if (record.version !== CONSENT_VERSION) return null;
    if (typeof record.functional !== "boolean" || typeof record.analytics !== "boolean" || typeof record.advertising !== "boolean") return null;
    if (typeof record.updatedAt !== "string") return null;
    const updatedAt = Date.parse(record.updatedAt);
    if (!Number.isFinite(updatedAt) || updatedAt > now + 5 * 60 * 1000 || now - updatedAt > CONSENT_MAX_AGE_MS) return null;
    return {
      version: CONSENT_VERSION,
      necessary: true,
      functional: record.functional,
      analytics: record.analytics,
      advertising: record.advertising,
      updatedAt: new Date(updatedAt).toISOString(),
    };
  } catch {
    return null;
  }
}

export function loadConsent(store: KeyValueStore | null = browserStore(), now = Date.now()) {
  return readConsentRecord(store?.getItem(CONSENT_KEY) ?? null, now);
}

export function saveConsent(choices: ConsentChoices, store: KeyValueStore | null = browserStore(), now = new Date()) {
  const record = consentRecord(choices, now);
  store?.setItem(CONSENT_KEY, JSON.stringify(record));
  return record;
}

export function allows(category: "necessary" | "functional" | "analytics" | "advertising", consent: StoredConsent | null) {
  if (category === "necessary") return true;
  return Boolean(consent?.[category]);
}

/** No analytics or advertising provider is installed. Consent alone does not load one. */
export function mountOptionalTracking(category: "analytics" | "advertising", consent: StoredConsent | null) {
  if (!allows(category, consent)) return false;
  return false;
}

function browserStore(): KeyValueStore | null {
  if (typeof window === "undefined") return null;
  return window.localStorage;
}
