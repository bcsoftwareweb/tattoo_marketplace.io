import { cancellationPolicyFor } from "@/lib/cancellation";
import { socialsFor } from "@/lib/social";
import type { DemoState } from "@/lib/types";

export function deriveState(state: DemoState): DemoState {
  const posts = (Array.isArray(state.posts) ? state.posts : []).map((post) => ({
    ...post,
    authorRole: post.authorRole ?? "customer",
    authorId: post.authorId ?? post.customerId ?? "",
    taggedArtistIds: Array.isArray(post.taggedArtistIds)
      ? post.taggedArtistIds
      : post.artistId
        ? [post.artistId]
        : [],
  }));
  const shops = Array.isArray(state.shops) ? state.shops : [];
  const hireRequests = Array.isArray(state.hireRequests) ? state.hireRequests : [];
  const artists = state.artists.map((artist) => {
    const reviews = state.reviews.filter((review) => review.artistId === artist.id && review.status === "published");
    const rating = reviews.length
      ? Math.round((reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length) * 10) / 10
      : 0;
    const priced = state.services.filter(
      (service) => service.artistId === artist.id && !/consult/i.test(service.name),
    );
    const startingPrice = priced.length ? Math.min(...priced.map((service) => service.minPrice)) : artist.startingPrice;
    const featured = artist.verificationStatus === "approved" ? artist.featured : false;
    const socials = socialsFor(artist.socials, artist.socials ? "" : artist.instagram);
    return {
      ...artist,
      shopIds: Array.isArray(artist.shopIds) ? artist.shopIds : [],
      socials,
      instagram: socials.instagram,
      cancellation: cancellationPolicyFor(artist.cancellation),
      rating,
      reviewCount: reviews.length,
      startingPrice,
      featured,
    };
  });
  const customers = (Array.isArray(state.customers) ? state.customers : []).map((customer) => ({
    ...customer,
    socials: socialsFor(customer.socials),
  }));
  return { ...state, artists, customers, posts, shops, hireRequests };
}
