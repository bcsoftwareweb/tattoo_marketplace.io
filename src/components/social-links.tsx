"use client";

import { SOCIAL_NETWORKS, listedSocials, socialsFor } from "@/lib/social";
import type { SocialProfiles } from "@/lib/types";
import { cn } from "@/lib/format";
import { Field, TextInput } from "@/components/ui";

export function SocialFields({ value, onChange }: { value: SocialProfiles; onChange: (next: SocialProfiles) => void }) {
  return (
    <fieldset className="grid gap-4">
      <legend className="text-sm font-medium">Social accounts</legend>
      <p className="text-xs text-mute">Optional. Add Instagram, TikTok, Facebook, LinkedIn, X, or YouTube. A handle or a full link both work. Leave a field blank to hide it.</p>
      <div className="grid gap-4 md:grid-cols-2">
        {SOCIAL_NETWORKS.map((network) => (
          <Field key={network.id} label={network.label}>
            <TextInput
              value={value[network.id]}
              placeholder={network.placeholder}
              onChange={(event) => onChange({ ...value, [network.id]: event.target.value })}
            />
          </Field>
        ))}
      </div>
    </fieldset>
  );
}

export function SocialLinkList({ socials, legacyInstagram = "", className }: { socials?: Partial<SocialProfiles> | null; legacyInstagram?: string; className?: string }) {
  const links = listedSocials(socialsFor(socials, socials ? "" : legacyInstagram));
  if (!links.length) return null;
  return (
    <ul className={cn("mt-4 flex flex-wrap gap-x-4 gap-y-2", className)}>
      {links.map((link) => (
        <li key={link.id}>
          <a href={link.href} target="_blank" rel="noreferrer" className="text-sm underline">{link.label}</a>
        </li>
      ))}
    </ul>
  );
}
