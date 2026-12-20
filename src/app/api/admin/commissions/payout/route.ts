import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { isAdmin, recordAdminAction } from "../../../../../lib/admin";
import { getDatabase } from "../../../../../lib/database";
import { getCurrentUser } from "../../../../../lib/session";

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (!isAdmin(user)) return NextResponse.json({ error: "관리자 권한이 필요합니다." }, { status: 403 });
  const body = await request.json().catch(() => null) as { partnerUserId?: unknown; reference?: unknown } | null;
  if (!body || typeof body.partnerUserId !== "string" || body.partnerUserId.length > 100 ||
      body.reference !== undefined && (typeof body.reference !== "string" || body.reference.length > 120)) {
    return NextResponse.json({ error: "정산 정보가 올바르지 않습니다." }, { status: 400 });
  }

  const database = getDatabase();
  const partner = database.prepare("SELECT user_id FROM partners WHERE user_id = ?").get(body.partnerUserId);
  if (!partner) return NextResponse.json({ error: "파트너를 찾을 수 없습니다." }, { status: 404 });
  const paidBy = database.prepare("SELECT 1 FROM admin_users WHERE user_id = ?").get(user.id) ? user.id : null;
  const now = new Date().toISOString();
  const payoutId = randomUUID();
  database.exec("BEGIN IMMEDIATE");
  try {
    const pending = database.prepare(`
      SELECT COUNT(*) AS count, COALESCE(SUM(amount), 0) AS amount
      FROM partner_commissions
      WHERE partner_user_id = ? AND status = 'pending' AND reversed_at IS NULL
    `).get(body.partnerUserId) as { count: number; amount: number };
    if (!pending.count || !pending.amount) {
      database.exec("ROLLBACK");
      return NextResponse.json({ error: "정산 대기 중인 수수료가 없습니다." }, { status: 409 });
    }
    const reference = typeof body.reference === "string" ? body.reference.trim() : "";
    database.prepare("INSERT INTO commission_payouts (id, partner_user_id, amount, reference, paid_by, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .run(payoutId, body.partnerUserId, pending.amount, reference, paidBy, now);
    database.prepare(`
      UPDATE partner_commissions
      SET status = 'paid', payout_id = ?, paid_at = ?
      WHERE partner_user_id = ? AND status = 'pending' AND reversed_at IS NULL
    `).run(payoutId, now, body.partnerUserId);
    recordAdminAction(user.id, "commissions_paid", "partner", body.partnerUserId, { payoutId, amount: pending.amount, count: pending.count, reference });
    database.exec("COMMIT");
    return NextResponse.json({ ok: true, payoutId, amount: pending.amount, count: pending.count });
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}
