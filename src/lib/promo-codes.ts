import "server-only";

import type { DatabaseSync } from "node:sqlite";
import { membershipPlans, type MembershipPlan } from "./payment-plans";

export function normalizePromoCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const code = value.trim().toUpperCase();
  return /^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(code) ? code : null;
}

export function getPromoQuote(database: DatabaseSync, plan: MembershipPlan, value: unknown) {
  const code = normalizePromoCode(value);
  if (!code) return null;
  const promotion = database.prepare("SELECT discount_percent FROM promo_codes WHERE code = ? AND active = 1")
    .get(code) as { discount_percent: number } | undefined;
  if (!promotion) return null;
  const originalAmount = membershipPlans[plan].price;
  const discountAmount = Math.floor(originalAmount * promotion.discount_percent / 100);
  return { code, discountPercent: promotion.discount_percent, originalAmount, discountAmount, amount: originalAmount - discountAmount };
}
