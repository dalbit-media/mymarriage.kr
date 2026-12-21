import { NextResponse } from "next/server";
import { isAdmin, recordAdminAction } from "../../../../lib/admin";
import { getDatabase } from "../../../../lib/database";
import { isTrustedMutationRequest } from "../../../../lib/mutation-request";
import { normalizePromoCode } from "../../../../lib/promo-codes";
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
  const body = await request.json().catch(() => null) as { code?: unknown; discountPercent?: unknown } | null;
  const code = normalizePromoCode(body?.code);
  if (!code || typeof body?.discountPercent !== "number" || !Number.isInteger(body.discountPercent) ||
      body.discountPercent < 1 || body.discountPercent > 99) {
    return NextResponse.json({ error: "코드는 영문·숫자·-·_ 3~32자, 할인율은 1~99% 정수로 입력해 주세요." }, { status: 400 });
  }
  const database = getDatabase();
  database.exec("BEGIN IMMEDIATE");
  try {
    const result = database.prepare("INSERT OR IGNORE INTO promo_codes (code, discount_percent, created_at) VALUES (?, ?, ?)")
      .run(code, body.discountPercent, new Date().toISOString());
    if (!result.changes) {
      database.exec("ROLLBACK");
      return NextResponse.json({ error: "이미 존재하는 코드입니다." }, { status: 409 });
    }
    recordAdminAction(auth.user.id, "promotion_created", "promo_code", code, { discountPercent: body.discountPercent });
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
  const body = await request.json().catch(() => null) as { code?: unknown; active?: unknown } | null;
  const code = normalizePromoCode(body?.code);
  if (!code || typeof body?.active !== "boolean") return NextResponse.json({ error: "프로모션 정보가 올바르지 않습니다." }, { status: 400 });
  const database = getDatabase();
  database.exec("BEGIN IMMEDIATE");
  try {
    const result = database.prepare("UPDATE promo_codes SET active = ? WHERE code = ?").run(body.active ? 1 : 0, code);
    if (!result.changes) {
      database.exec("ROLLBACK");
      return NextResponse.json({ error: "코드를 찾을 수 없습니다." }, { status: 404 });
    }
    recordAdminAction(auth.user.id, "promotion_status_updated", "promo_code", code, { active: body.active });
    database.exec("COMMIT");
    return NextResponse.json({ ok: true });
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}
