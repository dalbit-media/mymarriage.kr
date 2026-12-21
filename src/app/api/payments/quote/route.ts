import { NextResponse } from "next/server";
import { getDatabase } from "../../../../lib/database";
import { isTrustedMutationRequest } from "../../../../lib/mutation-request";
import { isMembershipPlan } from "../../../../lib/payment-plans";
import { getPromoQuote } from "../../../../lib/promo-codes";
import { getCurrentUser } from "../../../../lib/session";

export function OPTIONS() { return new NextResponse(null, { status: 403 }); }

export async function POST(request: Request) {
  if (!isTrustedMutationRequest(request)) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 403 });
  if (!await getCurrentUser()) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  const body = await request.json().catch(() => null) as { plan?: unknown; promoCode?: unknown } | null;
  if (!body || !isMembershipPlan(body.plan)) return NextResponse.json({ error: "선택한 멤버십이 올바르지 않습니다." }, { status: 400 });
  const quote = getPromoQuote(getDatabase(), body.plan, body.promoCode);
  if (!quote) return NextResponse.json({ error: "사용할 수 없는 프로모션 코드입니다." }, { status: 400 });
  return NextResponse.json(quote, { headers: { "Cache-Control": "no-store" } });
}
