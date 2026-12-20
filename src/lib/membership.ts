import { getDatabase } from "./database";

export function isLocalMembershipBypassEnabled() {
  return process.env.NODE_ENV === "development";
}

export function getMembershipStatus(userId: string) {
  if (isLocalMembershipBypassEnabled()) return { expiresAt: null, active: true };

  const membership = getDatabase()
    .prepare("SELECT expires_at FROM memberships WHERE user_id = ?")
    .get(userId) as { expires_at: string } | undefined;
  const expiresAt = membership?.expires_at ?? null;
  return {
    expiresAt,
    active: expiresAt !== null && Date.parse(expiresAt) > Date.now(),
  };
}
