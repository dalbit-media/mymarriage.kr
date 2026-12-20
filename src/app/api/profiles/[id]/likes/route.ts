import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabase } from "../../../../../lib/database";
import { ensureConversation } from "../../../../../lib/messaging";
import { getMembershipStatus } from "../../../../../lib/membership";
import { getCurrentUser } from "../../../../../lib/session";

type RouteContext = { params: Promise<{ id: string }> };
type ProfileData = { photos?: unknown };

function getPhotos(data: string) {
  const profile = JSON.parse(data) as ProfileData;
  return Array.isArray(profile.photos) ? profile.photos.filter((photo): photo is string => typeof photo === "string" && photo.length > 0) : [];
}

function photoKey(photo: string) {
  return createHash("sha256").update(photo).digest("hex");
}

async function getLikeContext(profileId: string, request: Request) {
  const user = await getCurrentUser();
  if (!user) return { response: NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 }) };
  if (user.id === profileId) return { response: NextResponse.json({ error: "내 프로필에는 좋아요를 보낼 수 없습니다." }, { status: 400 }) };
  if (!getMembershipStatus(user.id).active) return { response: NextResponse.json({ error: "멤버십 회원만 좋아요를 보낼 수 있습니다." }, { status: 403 }) };
  const database = getDatabase();
  const row = database.prepare("SELECT data FROM profiles WHERE user_id = ?").get(profileId) as { data: string } | undefined;
  if (!row) return { response: NextResponse.json({ error: "프로필을 찾을 수 없습니다." }, { status: 404 }) };
  const photos = getPhotos(row.data);
  const photoIndex = Number(new URL(request.url).searchParams.get("photoIndex"));
  if (!Number.isInteger(photoIndex) || photoIndex < 0 || photoIndex >= photos.length) {
    return { response: NextResponse.json({ error: "사진 정보를 확인할 수 없습니다." }, { status: 404 }) };
  }
  return { database, user, photoIndex, photo: photos[photoIndex] };
}

export async function GET(request: Request, { params }: RouteContext) {
  const { id } = await params;
  const context = await getLikeContext(id, request);
  if ("response" in context) return context.response;
  const key = photoKey(context.photo);
  const liked = Boolean(context.database.prepare(`
    SELECT 1 FROM profile_likes
    WHERE sender_user_id = ? AND recipient_user_id = ? AND photo_key = ?
  `).get(context.user.id, id, key));
  const mutual = Boolean(context.database.prepare(`
    SELECT 1 FROM profile_likes
    WHERE sender_user_id = ? AND recipient_user_id = ?
  `).get(id, context.user.id));
  const conversation = mutual ? context.database.prepare(`
    SELECT id, left_by_user_id, blocked_by_user_id FROM conversations
    WHERE user_a_id = ? AND user_b_id = ? OR user_a_id = ? AND user_b_id = ?
  `).get(...(context.user.id < id ? [context.user.id, id, id, context.user.id] : [id, context.user.id, context.user.id, id])) as { id: string; left_by_user_id: string | null; blocked_by_user_id: string | null } | undefined : undefined;
  return NextResponse.json({
    liked,
    matched: Boolean(conversation),
    conversationId: conversation?.id ?? null,
    canMessage: Boolean(conversation && !conversation.left_by_user_id && !conversation.blocked_by_user_id),
    reconnectRequired: conversation?.left_by_user_id === context.user.id && !conversation.blocked_by_user_id,
    blocked: Boolean(conversation?.blocked_by_user_id),
  });
}

export async function PUT(request: Request, { params }: RouteContext) {
  const { id } = await params;
  const context = await getLikeContext(id, request);
  if ("response" in context) return context.response;
  const now = new Date().toISOString();
  const key = photoKey(context.photo);
  const database = context.database;
  let conversationId: string | null = null;
  let matched = false;
  let blocked = false;
  let canMessage = false;
  let reconnectRequired = false;
  let transactionStarted = false;
  try {
    database.exec("BEGIN IMMEDIATE");
    transactionStarted = true;
    database.prepare(`
      INSERT OR IGNORE INTO profile_likes (sender_user_id, recipient_user_id, photo_key, photo_index, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(context.user.id, id, key, context.photoIndex, now);
    matched = Boolean(database.prepare(`
      SELECT 1 FROM profile_likes
      WHERE sender_user_id = ? AND recipient_user_id = ?
    `).get(id, context.user.id));
    if (matched) {
      const conversation = ensureConversation(database, context.user.id, id, now);
      conversationId = conversation.id;
      blocked = Boolean(conversation.blocked_by_user_id);
      if (!blocked && conversation.left_by_user_id === context.user.id) {
        database.prepare("UPDATE conversations SET left_by_user_id = NULL, left_at = NULL, updated_at = ? WHERE id = ?")
          .run(now, conversation.id);
      } else if (conversation.left_by_user_id) {
        reconnectRequired = conversation.left_by_user_id === context.user.id;
      }
      canMessage = !blocked && (!conversation.left_by_user_id || conversation.left_by_user_id === context.user.id);
    }
    database.exec("COMMIT");
    transactionStarted = false;
  } catch (error) {
    if (transactionStarted) database.exec("ROLLBACK");
    console.error("Could not save profile like", error);
    return NextResponse.json({ error: "좋아요를 저장하지 못했습니다." }, { status: 500 });
  }
  return NextResponse.json({ liked: true, matched, conversationId, canMessage, reconnectRequired, blocked });
}
