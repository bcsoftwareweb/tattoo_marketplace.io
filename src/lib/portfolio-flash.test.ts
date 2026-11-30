import { describe, expect, it } from "vitest";
import { artworkFeed } from "@/lib/artwork";
import { addPortfolio, updatePortfolio } from "@/lib/mutations";
import { createSeed } from "@/lib/seed";

const artist = { role: "artist" as const, userId: "nova-reyes" };

describe("flash portfolio", () => {
  it("keeps flash designs off Discover and on the artist's flash sheet", () => {
    const state = createSeed();
    const flash = state.portfolio.filter((item) => item.artistId === "nova-reyes" && item.kind === "flash");
    expect(flash.map((item) => item.title)).toEqual(["Olive sprig", "Fine-line moth"]);
    expect(flash.every((item) => item.available && item.price)).toBe(true);
    expect(artworkFeed(state).some((item) => flash.some((piece) => piece.id === item.id))).toBe(false);
    expect(artworkFeed(state).some((item) => item.artistId === "nova-reyes")).toBe(true);
  });

  it("requires a price when an artist uploads flash", () => {
    const state = createSeed();
    const styleId = state.artists.find((item) => item.id === artist.userId)!.styleIds[0];
    const draft = {
      image: "data:image/jpeg;base64,flash",
      title: "Dagger",
      description: "A small dagger from the sheet.",
      category: "Traditional flash",
      styleId,
      kind: "flash" as const,
    };
    expect(addPortfolio(state, artist.userId, draft, artist, "2026-11-30T16:00:00.000Z").error).toContain("price");
    const added = addPortfolio(state, artist.userId, { ...draft, price: 140 }, artist, "2026-11-30T16:00:00.000Z");
    expect(added.error).toBeUndefined();
    const piece = added.state.portfolio.find((item) => item.id === added.id);
    expect(piece).toMatchObject({ kind: "flash", price: 140, available: true });
    expect(artworkFeed(added.state).some((item) => item.id === added.id)).toBe(false);

    const taken = updatePortfolio(added.state, added.id!, { available: false }, artist);
    expect(taken.state.portfolio.find((item) => item.id === added.id)?.available).toBe(false);
  });
});
