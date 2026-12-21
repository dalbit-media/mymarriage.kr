const monthlyPrice = 49000;

export const membershipPlans = {
  "1month": { label: "1개월", description: "가볍게 시작하기", regularPrice: monthlyPrice, price: monthlyPrice, durationDays: 30 },
  "3months": { label: "3개월", description: "10% 할인", regularPrice: monthlyPrice * 3, price: 132300, durationDays: 90 },
  "6months": { label: "6개월", description: "20% 할인", regularPrice: monthlyPrice * 6, price: 235200, durationDays: 180 },
} as const;

export type MembershipPlan = keyof typeof membershipPlans;

export function isMembershipPlan(value: unknown): value is MembershipPlan {
  return typeof value === "string" && Object.hasOwn(membershipPlans, value);
}

export const partnerCommissionRate = 0.1;

export function isValidPartnerCommissionPercent(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value * 4) &&
    value >= partnerCommissionRate * 100 && value <= 100;
}
