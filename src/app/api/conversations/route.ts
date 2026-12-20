import { NextResponse } from "next/server";
import { getDatabase } from "../../../lib/database";
import { getMembershipStatus } from "../../../lib/membership";
import { getCurrentUser } from "../../../lib/session";

type ProfileData = {
  nickname?: unknown;
  role?: unknown;
  age?: unknown;
  photos?: unknown;
};

const text = (value: unknown) => typeof value === "string" ? value : "";
const firstPhoto = (value: unknown) => Array.isArray(value) ? value.find((photo): photo is string => typeof photo === "string") ?? "" : "";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (!getMembershipStatus(user.id).active) return NextResponse.json({ error: "멤버십 회원만 대화를 확인할 수 있습니다." }, { status: 403 });

  const rows = getDatabase().prepare(`
    SELECT conversations.id, conversations.user_a_id, conversations.user_b_id,
           conversations.left_by_user_id, conversations.left_at, conversations.blocked_by_user_id,
           conversations.created_at, conversations.updated_at,
           CASE WHEN conversations.user_a_id = ? THEN conversations.user_b_id ELSE conversations.user_a_id END AS other_user_id,
           profiles.data AS other_profile,
           members.last_read_at,
           (SELECT messages.id FROM conversation_messages messages
            WHERE messages.conversation_id = conversations.id
            ORDER BY messages.created_at DESC, messages.id DESC LIMIT 1) AS last_message_id,
           (SELECT messages.body FROM conversation_messages messages
            WHERE messages.conversation_id = conversations.id
            ORDER BY messages.created_at DESC, messages.id DESC LIMIT 1) AS last_message,
           (SELECT messages.sender_user_id FROM conversation_messages messages
            WHERE messages.conversation_id = conversations.id
            ORDER BY messages.created_at DESC, messages.id DESC LIMIT 1) AS last_sender_user_id,
           (SELECT messages.created_at FROM conversation_messages messages
            WHERE messages.conversation_id = conversations.id
            ORDER BY messages.created_at DESC, messages.id DESC LIMIT 1) AS last_message_at,
           (SELECT COUNT(*) FROM conversation_messages unread
            WHERE unread.conversation_id = conversations.id
              AND unread.sender_user_id <> ?
              AND unread.created_at > COALESCE(members.last_read_at, '')) AS unread_count
    FROM conversations
    JOIN conversation_members members ON members.conversation_id = conversations.id AND members.user_id = ?
    LEFT JOIN profiles ON profiles.user_id = CASE
      WHEN conversations.user_a_id = ? THEN conversations.user_b_id ELSE conversations.user_a_id END
    ORDER BY COALESCE(last_message_at, conversations.updated_at) DESC
  `).all(user.id, user.id, user.id, user.id) as {
    id: string;
    user_a_id: string;
    user_b_id: string;
    left_by_user_id: string | null;
    left_at: string | null;
    blocked_by_user_id: string | null;
    created_at: string;
    updated_at: string;
    other_user_id: string;
    other_profile: string | null;
    last_message_id: string | null;
    last_message: string | null;
    last_sender_user_id: string | null;
    last_message_at: string | null;
    unread_count: number;
  }[];

  return NextResponse.json({
    conversations: rows.map((row) => {
      const profile = row.other_profile ? JSON.parse(row.other_profile) as ProfileData : {};
      return {
        id: row.id,
        otherUserId: row.other_user_id,
        name: text(profile.nickname) || "익명의 인연",
        role: text(profile.role),
        age: text(profile.age),
        image: firstPhoto(profile.photos),
        lastMessageId: row.last_message_id,
        lastMessage: row.last_message,
        lastSenderUserId: row.last_sender_user_id,
        lastMessageAt: row.last_message_at,
        unreadCount: Number(row.unread_count),
        leftByUserId: row.left_by_user_id,
        leftAt: row.left_at,
        blockedByUserId: row.blocked_by_user_id,
        updatedAt: row.updated_at,
      };
    }),
  });
}
