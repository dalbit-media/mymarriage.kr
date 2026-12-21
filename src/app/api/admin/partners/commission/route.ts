import { NextResponse } from "next/server";
import { isAdmin, recordAdminAction } from "../../../../../lib/admin";
import { getDatabase } from "../../../../../lib/database";
import { isValidPartnerCommissionPercent } from "../../../../../lib/payment-plans";
import { getCurrentUser } from "../../../../../lib/session";

export async function PATCH(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (!isAdmin(user)) return NextResponse.json({ error: "관리자 권한이 필요합니다." }, { status: 403 });
  const body = await request.json().catch(() => null) as { partnerUserId?: unknown; commissionPercent?: unknown } | null;
  if (!body || typeof body.partnerUserId !== "string" || !body.partnerUserId || body.partnerUserId.length > 100 ||
      !isValidPartnerCommissionPercent(body.commissionPercent)) {
    return NextResponse.json({ error: "커미션은 10% 이상 100% 이하에서 0.25%p 단위로 입력해 주세요." }, { status: 400 });
  }
  const database = getDatabase();
  database.exec("BEGIN IMMEDIATE");
  try {
    const partner = database.prepare("SELECT commission_percent + commission_fraction_quarters / 4.0 AS commission_percent FROM partners WHERE user_id = ?").get(body.partnerUserId) as { commission_percent: number } | undefined;
    if (!partner) { database.exec("ROLLBACK"); return NextResponse.json({ error: "파트너를 찾을 수 없습니다." }, { status: 404 }); }
    const wholePercent = Math.floor(body.commissionPercent);
    const fractionQuarters = (body.commissionPercent - wholePercent) * 4;
    database.prepare("UPDATE partners SET commission_percent = ?, commission_fraction_quarters = ? WHERE user_id = ?").run(wholePercent, fractionQuarters, body.partnerUserId);
    recordAdminAction(user.id, "partner_commission_updated", "partner", body.partnerUserId, { previousPercent: partner.commission_percent, commissionPercent: body.commissionPercent });
    database.exec("COMMIT");
    return NextResponse.json({ ok: true, commissionPercent: body.commissionPercent });
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}
