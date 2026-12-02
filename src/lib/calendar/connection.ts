/**
 * Google sign-in cannot be completed in this app.
 * The site is a static export, so there is no private server to receive Google's
 * reply or to store a calendar grant. This function never reports a connection.
 */
export function calendarConnection() {
  return {
    connected: false as const,
    email: "",
    lastSyncedAt: "",
    detail: "Google Calendar is not connected. Your working hours and the times you hold here already stay off the public calendar. The marketplace owner still has to finish the private Google setup before this can open Google.",
  };
}
