export const membershipPlans = {
  "1month": { label: "1개월", description: "가볍게 시작하기", price: 49000, durationDays: 30 },
  "3months": { label: "3개월", description: "가장 많이 선택해요", price: 129000, durationDays: 90 },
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
