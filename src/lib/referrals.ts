import "server-only";

import { getDatabase } from "./database";

export const referralCookieName = "na-ui-gyeol-referral";
export const referralDurationSeconds = 30 * 24 * 60 * 60;

export function recordReferral(userId: string, token: string | undefined) {
  if (!token) return;
  getDatabase().prepare(`
    INSERT INTO referrals (user_id, partner_user_id, created_at)
    SELECT ?, partner_user_id, ? FROM referral_visits
    WHERE token = ? AND expires_at > ? AND partner_user_id <> ?
    ON CONFLICT(user_id) DO NOTHING
  `).run(userId, new Date().toISOString(), token, new Date().toISOString(), userId);
}
