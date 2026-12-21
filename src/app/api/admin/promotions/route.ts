import { NextResponse } from "next/server";
import { isAdmin, recordAdminAction } from "../../../../lib/admin";
import { getDatabase } from "../../../../lib/database";
import { isTrustedMutationRequest } from "../../../../lib/mutation-request";
import { isValidPromoDiscount, normalizePromoCode } from "../../../../lib/promo-codes";
import { getCurrentUser } from "../../../../lib/session";

async function authorize(request: Request) {
  if (!isTrustedMutationRequest(request)) return { error: NextResponse.json({ error: "잘못된 요청입니다." }, { status: 403 }) };
  const user = await getCurrentUser();
  if (!user) return { error: NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 }) };
  if (!isAdmin(user)) return { error: NextResponse.json({ error: "관리자 권한이 필요합니다." }, { status: 403 }) };
  return { user };
}

export function OPTIONS() { return new NextResponse(null, { status: 403 }); }

export async function POST(request: Request) {
  const auth = await authorize(request);
  if (auth.error) return auth.error;
  const body = await request.json().catch(() => null) as { code?: unknown; discountPercent?: unknown; partnerUserId?: unknown } | null;
  const code = normalizePromoCode(body?.code);
  if (!code || !isValidPromoDiscount(body?.discountPercent) || typeof body?.partnerUserId !== "string" || !body.partnerUserId || body.partnerUserId.length > 100) {
    return NextResponse.json({ error: "파트너를 선택하고 영문·숫자 3~32자 코드와 5% 단위의 5~30% 할인율을 입력해 주세요." }, { status: 400 });
  }
  const database = getDatabase();
  database.exec("BEGIN IMMEDIATE");
  try {
    if (!database.prepare("SELECT 1 FROM partners WHERE user_id = ?").get(body.partnerUserId)) {
      database.exec("ROLLBACK");
      return NextResponse.json({ error: "파트너를 찾을 수 없습니다." }, { status: 404 });
    }
    const result = database.prepare("INSERT OR IGNORE INTO promo_codes (code, discount_percent, partner_user_id, created_at) VALUES (?, ?, ?, ?)")
      .run(code, body.discountPercent, body.partnerUserId, new Date().toISOString());
    if (!result.changes) {
      database.exec("ROLLBACK");
      return NextResponse.json({ error: "이미 존재하는 코드입니다." }, { status: 409 });
    }
    recordAdminAction(auth.user.id, "promotion_created", "promo_code", code, { discountPercent: body.discountPercent, partnerUserId: body.partnerUserId });
    database.exec("COMMIT");
    return NextResponse.json({ ok: true });
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

export async function PATCH(request: Request) {
  const auth = await authorize(request);
  if (auth.error) return auth.error;
  const body = await request.json().catch(() => null) as { code?: unknown; active?: unknown; discountPercent?: unknown } | null;
  const code = typeof body?.code === "string" && /^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(body.code.trim().toUpperCase()) ? body.code.trim().toUpperCase() : null;
  const changingStatus = typeof body?.active === "boolean" && body.discountPercent === undefined;
  const discountPercent = isValidPromoDiscount(body?.discountPercent) ? body.discountPercent : null;
  const changingDiscount = discountPercent !== null && body?.active === undefined;
  if (!code || !body || (!changingStatus && !changingDiscount)) return NextResponse.json({ error: "프로모션 정보가 올바르지 않습니다." }, { status: 400 });
  const database = getDatabase();
  database.exec("BEGIN IMMEDIATE");
  try {
    const promotion = database.prepare("SELECT partner_user_id, discount_percent FROM promo_codes WHERE code = ?").get(code) as { partner_user_id: string | null; discount_percent: number } | undefined;
    if (changingStatus && body.active && promotion && (!normalizePromoCode(code) || !promotion.partner_user_id || !isValidPromoDiscount(promotion.discount_percent))) {
      database.exec("ROLLBACK");
      return NextResponse.json({ error: "파트너가 연결된 영문·숫자 코드만 사용할 수 있습니다." }, { status: 400 });
    }
    const result = changingStatus
      ? database.prepare("UPDATE promo_codes SET active = ? WHERE code = ?").run(body.active ? 1 : 0, code)
      : database.prepare("UPDATE promo_codes SET discount_percent = ? WHERE code = ? AND partner_user_id IS NOT NULL").run(discountPercent, code);
    if (!result.changes) {
      database.exec("ROLLBACK");
      return NextResponse.json({ error: "코드를 찾을 수 없습니다." }, { status: 404 });
    }
    recordAdminAction(auth.user.id, changingStatus ? "promotion_status_updated" : "promotion_discount_updated", "promo_code", code,
      changingStatus ? { active: body.active } : { discountPercent: body.discountPercent });
    database.exec("COMMIT");
    return NextResponse.json({ ok: true });
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}
