# Google Calendar setup

This marketplace is a static Next.js site. Artist, booking, and availability data live in the browser for the demo. There is no Supabase project, database, Edge Function, or payment server in this repository.

Because of that, an artist cannot finish Google sign-in here. The Connect Google Calendar button explains that and does not mark a calendar as connected. No Google access or refresh token is stored in the browser.

What works now:

- Approved artists set a buffer, how much notice they need, and how far ahead customers can book.
- Approved artists can hold a private time. The public calendar only treats that interval as busy. The reason is not stored or shown.
- Booking uses those rules together with working hours and existing appointments, so a requested time that overlaps a hold is rejected.

What the marketplace owner has to add before a real Google connection is possible:

1. A private server. GitHub Pages cannot keep a Google client secret or exchange Google's authorization code.
2. A Google Cloud OAuth client owned by the marketplace, with a redirect address on that server. Artists should never create a Cloud project.
3. Permission limited to seeing busy times and creating, updating, and deleting only events the marketplace created.
4. Encrypted storage for each artist's refresh token, with the encryption key kept in the server secret store.
5. A fresh busy-time check immediately before a booking is reserved. Cached busy times are not confirmation.
6. Appointment rows that store the Google event id for events this marketplace created, so disconnecting never deletes the artist's own events.

Until that server exists, do not put a Google client secret in the frontend, in local storage, or in the published site.
