import type { SocialProfiles } from "@/lib/types";

export const SOCIAL_NETWORKS = [
  { id: "instagram", label: "Instagram", placeholder: "@name" },
  { id: "tiktok", label: "TikTok", placeholder: "@name" },
  { id: "facebook", label: "Facebook", placeholder: "name or facebook.com/name" },
  { id: "linkedin", label: "LinkedIn", placeholder: "in/name or linkedin.com/in/name" },
  { id: "x", label: "X", placeholder: "@name" },
  { id: "youtube", label: "YouTube", placeholder: "@name or youtube.com/@name" },
] as const;

export type SocialNetwork = (typeof SOCIAL_NETWORKS)[number]["id"];

export function emptySocials(): SocialProfiles {
  return { instagram: "", tiktok: "", facebook: "", linkedin: "", x: "", youtube: "" };
}

function clean(value: string) {
  return value.trim().replace(/\s+/g, "");
}

export function socialsFor(input?: Partial<SocialProfiles> | null, legacyInstagram = ""): SocialProfiles {
  const base = emptySocials();
  const source = input ? { ...base, ...input } : { ...base, instagram: legacyInstagram };
  return {
    instagram: clean(source.instagram ?? ""),
    tiktok: clean(source.tiktok ?? ""),
    facebook: clean(source.facebook ?? ""),
    linkedin: clean(source.linkedin ?? ""),
    x: clean(source.x ?? ""),
    youtube: clean(source.youtube ?? ""),
  };
}

export function socialHref(network: SocialNetwork, value: string): string | null {
  const raw = clean(value);
  if (!raw || raw.length > 120) return null;
  if (/^https?:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      if (url.protocol !== "https:" && url.protocol !== "http:") return null;
      return url.toString();
    } catch {
      return null;
    }
  }
  if (/[^\w.@/-]/.test(raw)) return null;
  const handle = raw.replace(/^@/, "").replace(/^\/+/, "");
  if (!handle) return null;
  switch (network) {
    case "instagram":
      return `https://instagram.com/${handle}`;
    case "tiktok":
      return `https://www.tiktok.com/@${handle}`;
    case "facebook":
      return `https://facebook.com/${handle.replace(/^facebook\.com\//i, "")}`;
    case "linkedin": {
      const path = handle.replace(/^(www\.)?linkedin\.com\//i, "");
      return path.includes("/") ? `https://www.linkedin.com/${path}` : `https://www.linkedin.com/in/${path}`;
    }
    case "x":
      return `https://x.com/${handle}`;
    case "youtube":
      return handle.startsWith("channel/") || handle.startsWith("c/") || handle.startsWith("@")
        ? `https://www.youtube.com/${handle}`
        : `https://www.youtube.com/@${handle}`;
  }
}

export function listedSocials(socials: SocialProfiles) {
  return SOCIAL_NETWORKS.flatMap((network) => {
    const value = socials[network.id];
    const href = value ? socialHref(network.id, value) : null;
    return href ? [{ id: network.id, label: network.label, href }] : [];
  });
}

export function socialsError(input: SocialProfiles): string | null {
  for (const network of SOCIAL_NETWORKS) {
    const value = input[network.id].trim();
    if (value && !socialHref(network.id, value)) return `Enter a handle or link for ${network.label}.`;
  }
  return null;
}
