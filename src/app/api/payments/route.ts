import { randomBytes, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabase } from "../../../lib/database";
import { getMembershipStatus, isLocalMembershipBypassEnabled } from "../../../lib/membership";
import { isMembershipPlan, membershipPlans } from "../../../lib/payment-plans";
import { isTrustedMutationRequest } from "../../../lib/mutation-request";
import { getPromoQuote } from "../../../lib/promo-codes";
import { getRuntimeSetting } from "../../../lib/runtime-settings";
import { getCurrentUser } from "../../../lib/session";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    if (isLocalMembershipBypassEnabled()) return NextResponse.json({ expiresAt: null, active: true });
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  return NextResponse.json(getMembershipStatus(user.id));
}

export function OPTIONS() { return new NextResponse(null, { status: 403 }); }

export async function POST(request: Request) {
  if (!isTrustedMutationRequest(request)) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "결제하려면 먼저 로그인해 주세요." }, { status: 401 });
  const clientKey = getRuntimeSetting("NEXT_PUBLIC_TOSS_CLIENT_KEY").trim();
  if (!clientKey || !getRuntimeSetting("TOSS_PAYMENTS_SECRET_KEY").trim()) {
    return NextResponse.json({ error: "결제 서비스 설정이 완료되지 않았습니다." }, { status: 503 });
  }
  const body = await request.json().catch(() => null) as { plan?: unknown; promoCode?: unknown } | null;
  if (!body || !isMembershipPlan(body.plan)) return NextResponse.json({ error: "선택한 멤버십이 올바르지 않습니다." }, { status: 400 });
  if (body.promoCode !== undefined && typeof body.promoCode !== "string") return NextResponse.json({ error: "프로모션 코드가 올바르지 않습니다." }, { status: 400 });

  const plan = membershipPlans[body.plan];
  const database = getDatabase();
  const orderId = randomUUID();
  const now = new Date().toISOString();
  database.exec("BEGIN IMMEDIATE");
  try {
    const promo = body.promoCode?.trim() ? getPromoQuote(database, body.plan, body.promoCode) : null;
    if (body.promoCode?.trim() && (!promo || promo.partnerUserId === user.id)) {
      database.exec("ROLLBACK");
      return NextResponse.json({ error: "사용할 수 없는 프로모션 코드입니다." }, { status: 400 });
    }
    database.prepare("INSERT OR IGNORE INTO payment_customers (user_id, customer_key) VALUES (?, ?)")
      .run(user.id, randomBytes(32).toString("base64url"));
    const customer = database.prepare("SELECT customer_key FROM payment_customers WHERE user_id = ?").get(user.id) as { customer_key: string };
    const referral = database.prepare("SELECT partner_user_id FROM referrals WHERE user_id = ?").get(user.id) as { partner_user_id: string } | undefined;
    const paymentId = randomUUID();
    database.prepare(`
      INSERT INTO payments (id, order_id, user_id, partner_user_id, plan_id, amount, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)
    `).run(paymentId, orderId, user.id, promo?.partnerUserId ?? referral?.partner_user_id ?? null, body.plan, promo?.amount ?? plan.price, now, now);
    if (promo) database.prepare(`
      INSERT INTO payment_promotions (payment_id, code, original_amount, discount_amount, discount_percent)
      VALUES (?, ?, ?, ?, ?)
    `).run(paymentId, promo.code, promo.originalAmount, promo.discountAmount, promo.discountPercent);
    database.exec("COMMIT");
    return NextResponse.json({
      clientKey,
      customerKey: customer.customer_key,
      orderId,
      amount: promo?.amount ?? plan.price,
      orderName: `나의결혼 ${plan.label} 멤버십`,
    });
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}
