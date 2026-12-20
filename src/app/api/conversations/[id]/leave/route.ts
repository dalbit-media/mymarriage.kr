import { NextResponse } from "next/server";
import { getDatabase } from "../../../../../lib/database";
import { getConversationForUser } from "../../../../../lib/messaging";
import { getMembershipStatus } from "../../../../../lib/membership";
import { getCurrentUser } from "../../../../../lib/session";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: RouteContext) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (!getMembershipStatus(user.id).active) return NextResponse.json({ error: "멤버십 회원만 대화를 이용할 수 있습니다." }, { status: 403 });
  const database = getDatabase();
  const conversation = getConversationForUser(database, id, user.id);
  if (!conversation) return NextResponse.json({ error: "대화를 찾을 수 없습니다." }, { status: 404 });
  if (conversation.blocked_by_user_id) return NextResponse.json({ error: "신고가 접수되어 대화가 차단되었습니다." }, { status: 409 });

  const now = new Date().toISOString();
  database.prepare(`
    UPDATE conversations
    SET left_by_user_id = ?, left_at = ?, updated_at = ?
    WHERE id = ? AND left_by_user_id IS NULL AND blocked_by_user_id IS NULL
  `).run(user.id, now, now, id);
  return NextResponse.json({ leftByUserId: user.id });
}
