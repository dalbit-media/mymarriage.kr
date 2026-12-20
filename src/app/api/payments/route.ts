import { randomBytes, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabase } from "../../../lib/database";
import { getMembershipStatus, isLocalMembershipBypassEnabled } from "../../../lib/membership";
import { isMembershipPlan, membershipPlans } from "../../../lib/payment-plans";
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

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "결제하려면 먼저 로그인해 주세요." }, { status: 401 });
  const clientKey = getRuntimeSetting("NEXT_PUBLIC_TOSS_CLIENT_KEY").trim();
  if (!clientKey || !getRuntimeSetting("TOSS_PAYMENTS_SECRET_KEY").trim()) {
    return NextResponse.json({ error: "결제 서비스 설정이 완료되지 않았습니다." }, { status: 503 });
  }
  const body = await request.json().catch(() => null) as { plan?: unknown } | null;
  if (!body || !isMembershipPlan(body.plan)) return NextResponse.json({ error: "선택한 멤버십이 올바르지 않습니다." }, { status: 400 });

  const plan = membershipPlans[body.plan];
  const database = getDatabase();
  const orderId = randomUUID();
  const now = new Date().toISOString();
  database.exec("BEGIN IMMEDIATE");
  try {
    database.prepare("INSERT OR IGNORE INTO payment_customers (user_id, customer_key) VALUES (?, ?)")
      .run(user.id, randomBytes(32).toString("base64url"));
    const customer = database.prepare("SELECT customer_key FROM payment_customers WHERE user_id = ?").get(user.id) as { customer_key: string };
    const referral = database.prepare("SELECT partner_user_id FROM referrals WHERE user_id = ?").get(user.id) as { partner_user_id: string } | undefined;
    database.prepare(`
      INSERT INTO payments (id, order_id, user_id, partner_user_id, plan_id, amount, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)
    `).run(randomUUID(), orderId, user.id, referral?.partner_user_id ?? null, body.plan, plan.price, now, now);
    database.exec("COMMIT");
    return NextResponse.json({
      clientKey,
      customerKey: customer.customer_key,
      orderId,
      amount: plan.price,
      orderName: `나의결혼 ${plan.label} 멤버십`,
    });
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}
