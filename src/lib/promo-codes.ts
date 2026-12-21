import "server-only";

import type { DatabaseSync } from "node:sqlite";
import { membershipPlans, type MembershipPlan } from "./payment-plans";

export function normalizePromoCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const code = value.trim().toUpperCase();
  return /^[A-Z0-9]{3,32}$/.test(code) ? code : null;
}

export const promoCookieName = "na-ui-gyeol-promo";

export function isValidPromoDiscount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 5 && value <= 30 && value % 5 === 0;
}

export function getPromoQuote(database: DatabaseSync, plan: MembershipPlan, value: unknown) {
  const code = normalizePromoCode(value);
  if (!code) return null;
  const promotion = database.prepare("SELECT discount_percent, partner_user_id FROM promo_codes WHERE code = ? AND active = 1")
    .get(code) as { discount_percent: number; partner_user_id: string | null } | undefined;
  if (!promotion || !promotion.partner_user_id || !isValidPromoDiscount(promotion.discount_percent)) return null;
  const originalAmount = membershipPlans[plan].price;
  const discountAmount = Math.floor(originalAmount * promotion.discount_percent / 100);
  return { code, discountPercent: promotion.discount_percent, originalAmount, discountAmount, amount: originalAmount - discountAmount, partnerUserId: promotion.partner_user_id };
}
