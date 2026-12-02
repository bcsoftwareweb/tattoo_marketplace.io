import { describe, expect, it } from "vitest";
import {
  CONSENT_KEY,
  CONSENT_MAX_AGE_MS,
  CONSENT_VERSION,
  loadConsent,
  mountOptionalTracking,
  readConsentRecord,
  saveConsent,
  type KeyValueStore,
} from "@/lib/consent";
import { readSavedArtwork, readSearchHistory, writeSavedArtwork, writeSearchHistory } from "@/lib/preferences";

function memory(initial: Record<string, string> = {}): KeyValueStore & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => { data[key] = value; },
  };
}

const now = new Date("2026-11-10T12:00:00Z");

describe("cookie consent", () => {
  it("treats a first visit as no choice", () => {
    expect(loadConsent(memory(), now.getTime())).toBeNull();
  });

  it("stores accept all, reject optional, and a custom mix", () => {
    const store = memory();
    const accepted = saveConsent({ functional: true, analytics: true, advertising: true }, store, now);
    expect(accepted.necessary).toBe(true);
    expect(loadConsent(store, now.getTime())).toMatchObject({ functional: true, analytics: true, advertising: true, version: CONSENT_VERSION });

    saveConsent({ functional: false, analytics: false, advertising: false }, store, now);
    expect(loadConsent(store, now.getTime())).toMatchObject({ functional: false, analytics: false, advertising: false, necessary: true });

    saveConsent({ functional: true, analytics: false, advertising: true }, store, now);
    expect(loadConsent(store, now.getTime())).toMatchObject({ functional: true, analytics: false, advertising: true });
  });

  it("keeps a saved choice and drops invalid or expired ones", () => {
    const store = memory();
    saveConsent({ functional: true, analytics: false, advertising: false }, store, now);
    expect(loadConsent(store, now.getTime() + 24 * 60 * 60 * 1000)?.functional).toBe(true);
    expect(loadConsent(store, now.getTime() + CONSENT_MAX_AGE_MS + 1000)).toBeNull();
    expect(readConsentRecord("not json", now.getTime())).toBeNull();
    expect(readConsentRecord(JSON.stringify({ version: 99, functional: true, analytics: false, advertising: false, updatedAt: now.toISOString() }), now.getTime())).toBeNull();
    expect(readConsentRecord(JSON.stringify({ version: 1, functional: "yes", analytics: false, advertising: false, updatedAt: now.toISOString() }), now.getTime())).toBeNull();
  });

  it("keeps necessary on even if a stored record says otherwise", () => {
    const raw = JSON.stringify({ version: 1, necessary: false, functional: false, analytics: false, advertising: false, updatedAt: now.toISOString() });
    expect(readConsentRecord(raw, now.getTime())?.necessary).toBe(true);
  });

  it("does not load optional tracking, with or without consent", () => {
    const accepted = saveConsent({ functional: true, analytics: true, advertising: true }, memory(), now);
    const rejected = saveConsent({ functional: false, analytics: false, advertising: false }, memory(), now);
    expect(mountOptionalTracking("analytics", null)).toBe(false);
    expect(mountOptionalTracking("analytics", accepted)).toBe(false);
    expect(mountOptionalTracking("advertising", accepted)).toBe(false);
    expect(mountOptionalTracking("advertising", rejected)).toBe(false);
  });

  it("remembers saved art and searches only after functional consent", () => {
    const store = memory({ [CONSENT_KEY]: "" });
    store.setItem("blackline.saved-art.v1", JSON.stringify(["piece-1"]));
    store.setItem("blackline.searches.v1", JSON.stringify([{ query: "fineline", styleId: "", borough: "", placement: "" }]));
    const rejected = saveConsent({ functional: false, analytics: false, advertising: false }, memory(), now);
    expect(readSavedArtwork(rejected, store)).toEqual([]);
    expect(writeSavedArtwork(["piece-2"], rejected, store)).toBe(false);
    expect(store.getItem("blackline.saved-art.v1")).toBe(JSON.stringify(["piece-1"]));
    expect(readSearchHistory(rejected, store)).toEqual([]);
    expect(writeSearchHistory([{ query: "ornamental", styleId: "", borough: "", placement: "" }], rejected, store)).toBe(false);

    const allowed = saveConsent({ functional: true, analytics: false, advertising: false }, memory(), now);
    expect(readSavedArtwork(allowed, store)).toEqual(["piece-1"]);
    expect(writeSearchHistory([{ query: "ornamental", styleId: "fine-line", borough: "Brooklyn", placement: "Forearm" }], allowed, store)).toBe(true);
    expect(readSearchHistory(allowed, store)[0]?.query).toBe("ornamental");
  });
});
