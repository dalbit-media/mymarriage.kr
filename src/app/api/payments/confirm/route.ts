import { NextResponse } from "next/server";
import { getDatabase } from "../../../../lib/database";
import { getMembershipStatus } from "../../../../lib/membership";
import { isTrustedMutationRequest } from "../../../../lib/mutation-request";
import { isMembershipPlan, isValidPartnerCommissionPercent, membershipPlans } from "../../../../lib/payment-plans";
import { getRuntimeSetting } from "../../../../lib/runtime-settings";
import { getCurrentUser } from "../../../../lib/session";

type PaymentRecord = {
  id: string;
  order_id: string;
  user_id: string;
  partner_user_id: string | null;
  plan_id: string;
  amount: number;
  status: string;
  payment_key: string | null;
};

type TossPayment = {
  paymentKey: string;
  orderId: string;
  totalAmount: number;
  status: string;
};

export function OPTIONS() { return new NextResponse(null, { status: 403 }); }

export async function POST(request: Request) {
  if (!isTrustedMutationRequest(request)) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  const secretKey = getRuntimeSetting("TOSS_PAYMENTS_SECRET_KEY").trim();
  if (!secretKey) return NextResponse.json({ error: "결제 서비스 설정이 완료되지 않았습니다." }, { status: 503 });
  const body = await request.json().catch(() => null) as { paymentKey?: unknown; orderId?: unknown; amount?: unknown } | null;
  if (!body || typeof body.paymentKey !== "string" || body.paymentKey.length < 1 || body.paymentKey.length > 200 ||
      typeof body.orderId !== "string" || body.orderId.length > 64 ||
      typeof body.amount !== "number" || !Number.isSafeInteger(body.amount) || body.amount < 1) {
    return NextResponse.json({ error: "결제 승인 정보가 올바르지 않습니다." }, { status: 400 });
  }

  const database = getDatabase();
  const order = database.prepare("SELECT * FROM payments WHERE order_id = ? AND user_id = ?").get(body.orderId, user.id) as PaymentRecord | undefined;
  if (!order) return NextResponse.json({ error: "결제 주문을 찾을 수 없습니다." }, { status: 404 });
  if (order.amount !== body.amount) return NextResponse.json({ error: "결제 금액이 주문 정보와 일치하지 않습니다." }, { status: 400 });
  if (order.status === "paid") {
    if (order.payment_key !== body.paymentKey) return NextResponse.json({ error: "이미 다른 결제 정보로 처리된 주문입니다." }, { status: 409 });
    const expiresAt = getMembershipStatus(user.id).expiresAt;
    return NextResponse.json({ ok: true, expiresAt });
  }
  if (order.status !== "pending" || !isMembershipPlan(order.plan_id)) {
    return NextResponse.json({ error: "처리할 수 없는 결제 주문입니다." }, { status: 409 });
  }

  let tossPayment: TossPayment;
  try {
    const authorization = `Basic ${Buffer.from(`${secretKey}:`).toString("base64")}`;
    let response = await fetch("https://api.tosspayments.com/v1/payments/confirm", {
      method: "POST",
      headers: {
        Authorization: authorization,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ paymentKey: body.paymentKey, orderId: body.orderId, amount: body.amount }),
      cache: "no-store",
    });
    if (!response.ok) {
      const confirmationStatus = response.status;
      response = await fetch(`https://api.tosspayments.com/v1/payments/${encodeURIComponent(body.paymentKey)}`, {
        headers: { Authorization: authorization },
        cache: "no-store",
      });
      if (!response.ok) {
        console.error("Toss Payments confirmation failed", { confirmationStatus, lookupStatus: response.status, orderId: body.orderId });
        return NextResponse.json({ error: "결제를 승인하지 못했습니다. 다시 시도해 주세요." }, { status: 502 });
      }
    }
    tossPayment = await response.json() as TossPayment;
  } catch (error) {
    console.error("Toss Payments confirmation request failed", error);
    return NextResponse.json({ error: "결제 승인 결과를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요." }, { status: 502 });
  }
  if (tossPayment.status !== "DONE" || tossPayment.paymentKey !== body.paymentKey ||
      tossPayment.orderId !== order.order_id || tossPayment.totalAmount !== order.amount) {
    console.error("Toss Payments confirmation did not match the stored order", { orderId: body.orderId });
    return NextResponse.json({ error: "결제 승인 정보가 주문 정보와 일치하지 않습니다." }, { status: 409 });
  }

  const now = new Date();
  const nowIso = now.toISOString();
  database.exec("BEGIN IMMEDIATE");
  try {
    const latestOrder = database.prepare("SELECT status, payment_key FROM payments WHERE id = ?").get(order.id) as { status: string; payment_key: string | null };
    if (latestOrder.status === "paid") {
      if (latestOrder.payment_key !== body.paymentKey) {
        database.exec("ROLLBACK");
        return NextResponse.json({ error: "이미 다른 결제 정보로 처리된 주문입니다." }, { status: 409 });
      }
    } else {
      if (latestOrder.status !== "pending") {
        database.exec("ROLLBACK");
        return NextResponse.json({ error: "처리할 수 없는 결제 주문입니다." }, { status: 409 });
      }
      database.prepare("UPDATE payments SET status = 'paid', payment_key = ?, paid_at = ?, updated_at = ? WHERE id = ?")
        .run(body.paymentKey, nowIso, nowIso, order.id);
      const membership = database.prepare("SELECT expires_at FROM memberships WHERE user_id = ?").get(user.id) as { expires_at: string } | undefined;
      const existingExpiry = membership ? Date.parse(membership.expires_at) : 0;
      const start = Math.max(now.getTime(), Number.isFinite(existingExpiry) ? existingExpiry : 0);
      const expiresAt = new Date(start + membershipPlans[order.plan_id].durationDays * 24 * 60 * 60 * 1000).toISOString();
      database.prepare(`
        INSERT INTO memberships (user_id, expires_at, updated_at) VALUES (?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET expires_at = excluded.expires_at, updated_at = excluded.updated_at
      `).run(user.id, expiresAt, nowIso);
      if (order.partner_user_id) {
        const partner = database.prepare("SELECT commission_percent + commission_fraction_quarters / 4.0 AS commission_percent FROM partners WHERE user_id = ?").get(order.partner_user_id) as { commission_percent: number } | undefined;
        if (!partner || !isValidPartnerCommissionPercent(partner.commission_percent)) throw new Error("Partner commission rate is invalid");
        const commission = Math.floor(order.amount * (partner.commission_percent * 4) / 400);
        database.prepare("INSERT INTO partner_commissions (payment_id, partner_user_id, amount, created_at) VALUES (?, ?, ?, ?)")
          .run(order.id, order.partner_user_id, commission, nowIso);
      }
    }
    database.exec("COMMIT");
    return NextResponse.json({ ok: true, expiresAt: getMembershipStatus(user.id).expiresAt });
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}
