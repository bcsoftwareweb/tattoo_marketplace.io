"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { loadConsent, saveConsent, type ConsentChoices, type StoredConsent } from "@/lib/consent";

interface ConsentValue {
  ready: boolean;
  consent: StoredConsent | null;
  acceptAll: () => void;
  rejectOptional: () => void;
  savePreferences: (choices: ConsentChoices) => void;
}

const ConsentContext = createContext<ConsentValue | null>(null);

export function ConsentProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [consent, setConsent] = useState<StoredConsent | null>(null);

  useEffect(() => {
    setConsent(loadConsent());
    setReady(true);
  }, []);

  const value = useMemo<ConsentValue>(() => ({
    ready,
    consent,
    acceptAll: () => setConsent(saveConsent({ functional: true, analytics: true, advertising: true })),
    rejectOptional: () => setConsent(saveConsent({ functional: false, analytics: false, advertising: false })),
    savePreferences: (choices) => setConsent(saveConsent(choices)),
  }), [ready, consent]);

  return <ConsentContext.Provider value={value}>{children}</ConsentContext.Provider>;
}

export function useConsent() {
  const value = useContext(ConsentContext);
  if (!value) throw new Error("Cookie preferences are unavailable.");
  return value;
}
