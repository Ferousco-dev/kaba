/** "Gone in 42 min", "Gone in under a minute". Expiry is judged by the server's clock. */
export function timeLeft(expiresAt: number, serverNow: number): string | null {
  const ms = expiresAt - serverNow;
  if (ms <= 0) return null;
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "Gone in under a minute";
  return `Gone in ${minutes} min`;
}

export function addedAgo(createdAt: number, serverNow: number): string {
  const minutes = Math.max(0, Math.floor((serverNow - createdAt) / 60_000));
  if (minutes < 1) return "Added just now";
  return `Added ${minutes} min ago`;
}
