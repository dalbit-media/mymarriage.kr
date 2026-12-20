import { NextResponse } from "next/server";
import { getDatabase } from "../../../../lib/database";
import { getCurrentUser } from "../../../../lib/session";

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  const body = await request.json().catch(() => null) as { orderId?: unknown } | null;
  if (!body || typeof body.orderId !== "string" || body.orderId.length > 64) {
    return NextResponse.json({ error: "결제 주문 정보가 올바르지 않습니다." }, { status: 400 });
  }
  getDatabase().prepare("UPDATE payments SET status = 'failed', updated_at = ? WHERE order_id = ? AND user_id = ? AND status = 'pending'")
    .run(new Date().toISOString(), body.orderId, user.id);
  return NextResponse.json({ ok: true });
}
