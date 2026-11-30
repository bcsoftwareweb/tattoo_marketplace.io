import { describe, expect, it } from "vitest";
import { socialHref, socialsError, socialsFor } from "@/lib/social";

describe("social profiles", () => {
  it("keeps a legacy Instagram handle when no social profile is saved", () => {
    expect(socialsFor(undefined, "@novareyes.ink").instagram).toBe("@novareyes.ink");
    expect(socialsFor(undefined, "@novareyes.ink").tiktok).toBe("");
  });

  it("turns handles and links into profile URLs", () => {
    expect(socialHref("instagram", "@novareyes.ink")).toBe("https://instagram.com/novareyes.ink");
    expect(socialHref("tiktok", "@novareyes.ink")).toBe("https://www.tiktok.com/@novareyes.ink");
    expect(socialHref("facebook", "NovaReyesInk")).toBe("https://facebook.com/NovaReyesInk");
    expect(socialHref("linkedin", "in/nova-reyes")).toBe("https://www.linkedin.com/in/nova-reyes");
    expect(socialHref("x", "@novareyes")).toBe("https://x.com/novareyes");
    expect(socialHref("youtube", "https://www.youtube.com/@novareyes")).toBe("https://www.youtube.com/@novareyes");
  });

  it("rejects a handle that is not a link or a name", () => {
    expect(socialsError(socialsFor({ instagram: "bad!" }))).toContain("Instagram");
    expect(socialsError(socialsFor({ instagram: "@novareyes.ink" }))).toBeNull();
  });
});
