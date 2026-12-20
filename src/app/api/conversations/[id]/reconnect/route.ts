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
  if (conversation.blocked_by_user_id) return NextResponse.json({ error: "신고 접수된 대화는 다시 연결할 수 없습니다." }, { status: 409 });
  if (conversation.left_by_user_id !== user.id) return NextResponse.json({ error: "다시 연결할 수 있는 대화가 아닙니다." }, { status: 409 });

  const otherUserId = conversation.user_a_id === user.id ? conversation.user_b_id : conversation.user_a_id;
  const mutual = database.prepare(`
    SELECT 1 FROM profile_likes own
    WHERE own.sender_user_id = ? AND own.recipient_user_id = ?
      AND EXISTS (
        SELECT 1 FROM profile_likes reciprocal
        WHERE reciprocal.sender_user_id = ? AND reciprocal.recipient_user_id = ?
      )
    LIMIT 1
  `).get(user.id, otherUserId, otherUserId, user.id);
  const acceptedInterest = database.prepare(`
    SELECT 1 FROM interests
    WHERE status = 'accepted' AND (
      (sender_user_id = ? AND recipient_user_id = ?)
      OR (sender_user_id = ? AND recipient_user_id = ?)
    )
    LIMIT 1
  `).get(user.id, otherUserId, otherUserId, user.id);
  if (!mutual && !acceptedInterest) return NextResponse.json({ error: "서로 좋아요를 보낸 뒤 다시 연결할 수 있습니다." }, { status: 409 });

  const now = new Date().toISOString();
  database.prepare("UPDATE conversations SET left_by_user_id = NULL, left_at = NULL, updated_at = ? WHERE id = ? AND left_by_user_id = ?")
    .run(now, id, user.id);
  return NextResponse.json({ reconnected: true });
}
