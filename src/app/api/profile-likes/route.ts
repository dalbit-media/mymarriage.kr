import { createHash } from "node:crypto";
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
const photosFrom = (value: unknown) => Array.isArray(value) ? value.filter((photo): photo is string => typeof photo === "string") : [];

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (!getMembershipStatus(user.id).active) return NextResponse.json({ error: "멤버십 회원만 받은 좋아요를 확인할 수 있습니다." }, { status: 403 });

  const database = getDatabase();
  const ownProfile = database.prepare("SELECT data FROM profiles WHERE user_id = ?").get(user.id) as { data: string } | undefined;
  const ownPhotos = ownProfile ? photosFrom((JSON.parse(ownProfile.data) as ProfileData).photos) : [];
  const rows = database.prepare(`
    SELECT likes.sender_user_id, likes.photo_key, likes.photo_index, likes.created_at,
           sender_profile.data AS sender_data,
           EXISTS (
             SELECT 1 FROM profile_likes reciprocal
             WHERE reciprocal.sender_user_id = likes.recipient_user_id
               AND reciprocal.recipient_user_id = likes.sender_user_id
           ) AS mutual,
           conversations.id AS conversation_id,
           conversations.left_by_user_id, conversations.blocked_by_user_id
    FROM profile_likes likes
    JOIN profiles sender_profile ON sender_profile.user_id = likes.sender_user_id
    LEFT JOIN conversations ON conversations.user_a_id = CASE
      WHEN likes.sender_user_id < likes.recipient_user_id THEN likes.sender_user_id ELSE likes.recipient_user_id END
      AND conversations.user_b_id = CASE
      WHEN likes.sender_user_id < likes.recipient_user_id THEN likes.recipient_user_id ELSE likes.sender_user_id END
    WHERE likes.recipient_user_id = ?
    ORDER BY likes.created_at DESC
    LIMIT 200
  `).all(user.id) as {
    sender_user_id: string;
    photo_key: string;
    photo_index: number;
    created_at: string;
    sender_data: string;
    mutual: number;
    conversation_id: string | null;
    left_by_user_id: string | null;
    blocked_by_user_id: string | null;
  }[];

  return NextResponse.json({
    likes: rows.map((row) => {
      const sender = JSON.parse(row.sender_data) as ProfileData;
      const matchedPhotoIndex = ownPhotos.findIndex((photo) => createHash("sha256").update(photo).digest("hex") === row.photo_key);
      const likedPhotoIndex = matchedPhotoIndex >= 0 ? matchedPhotoIndex : row.photo_index;
      const conversationReady = Boolean(row.conversation_id && !row.left_by_user_id && !row.blocked_by_user_id);
      return {
        senderUserId: row.sender_user_id,
        senderName: text(sender.nickname) || "익명의 인연",
        senderRole: text(sender.role),
        senderAge: text(sender.age),
        senderImage: photosFrom(sender.photos)[0] ?? "",
        likedPhoto: matchedPhotoIndex >= 0 ? ownPhotos[matchedPhotoIndex] : "",
        likedPhotoAvailable: matchedPhotoIndex >= 0,
        likedPhotoIndex,
        createdAt: row.created_at,
        matched: Boolean(row.mutual && row.conversation_id),
        conversationId: row.conversation_id,
        canMessage: conversationReady,
      };
    }),
  });
}
