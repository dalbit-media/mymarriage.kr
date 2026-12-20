import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabase } from "../../../../../lib/database";
import { getConversationForUser } from "../../../../../lib/messaging";
import { getMembershipStatus } from "../../../../../lib/membership";
import { getCurrentUser } from "../../../../../lib/session";

type RouteContext = { params: Promise<{ id: string }> };
type MessageRow = { id: string; sender_user_id: string; body: string; created_at: string };

async function getContext(conversationId: string) {
  const user = await getCurrentUser();
  if (!user) return { response: NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 }) };
  if (!getMembershipStatus(user.id).active) return { response: NextResponse.json({ error: "멤버십 회원만 대화를 이용할 수 있습니다." }, { status: 403 }) };
  const database = getDatabase();
  const conversation = getConversationForUser(database, conversationId, user.id);
  if (!conversation) return { response: NextResponse.json({ error: "대화를 찾을 수 없습니다." }, { status: 404 }) };
  return { database, conversation, user };
}

export async function GET(request: Request, { params }: RouteContext) {
  const { id } = await params;
  const context = await getContext(id);
  if ("response" in context) return context.response;

  const url = new URL(request.url);
  const requestedLimit = Number(url.searchParams.get("limit") ?? 50);
  const limit = Number.isInteger(requestedLimit) ? Math.min(50, Math.max(1, requestedLimit)) : 50;
  const before = url.searchParams.get("before");
  const beforeId = url.searchParams.get("beforeId");
  if (Boolean(before) !== Boolean(beforeId) || (before && Number.isNaN(Date.parse(before)))) {
    return NextResponse.json({ error: "메시지 페이지 정보가 올바르지 않습니다." }, { status: 400 });
  }

  const otherUserId = context.conversation.user_a_id === context.user.id ? context.conversation.user_b_id : context.conversation.user_a_id;
  const otherReadRow = context.database.prepare("SELECT last_read_at FROM conversation_members WHERE conversation_id = ? AND user_id = ?")
    .get(id, otherUserId) as { last_read_at: string | null } | undefined;
  const query = before
    ? context.database.prepare(`
      SELECT id, sender_user_id, body, created_at FROM conversation_messages
      WHERE conversation_id = ? AND (created_at < ? OR (created_at = ? AND id < ?))
      ORDER BY created_at DESC, id DESC LIMIT ?
    `).all(id, before, before, beforeId, limit + 1)
    : context.database.prepare(`
      SELECT id, sender_user_id, body, created_at FROM conversation_messages
      WHERE conversation_id = ?
      ORDER BY created_at DESC, id DESC LIMIT ?
    `).all(id, limit + 1);
  const hasMore = query.length > limit;
  const messages = query.slice(0, limit) as MessageRow[];

  if (!before) {
    const latestMessageAt = messages[0]?.created_at;
    if (latestMessageAt) {
      context.database.prepare(`
        UPDATE conversation_members SET last_read_at = ?
        WHERE conversation_id = ? AND user_id = ? AND (last_read_at IS NULL OR last_read_at < ?)
      `).run(latestMessageAt, id, context.user.id, latestMessageAt);
    }
  }

  return NextResponse.json({
    messages: messages.reverse().map((message) => ({
      id: message.id,
      senderUserId: message.sender_user_id,
      body: message.body,
      createdAt: message.created_at,
      mine: message.sender_user_id === context.user.id,
      read: message.sender_user_id === context.user.id && Boolean(otherReadRow?.last_read_at && otherReadRow.last_read_at >= message.created_at),
    })),
    hasMore,
  });
}

export async function POST(request: Request, { params }: RouteContext) {
  const { id } = await params;
  const context = await getContext(id);
  if ("response" in context) return context.response;
  if (context.conversation.left_by_user_id || context.conversation.blocked_by_user_id) {
    return NextResponse.json({ error: "대화가 중단되어 메시지를 보낼 수 없습니다." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "메시지 형식이 올바르지 않습니다." }, { status: 400 });
  }
  const message = body && typeof body === "object" && !Array.isArray(body) ? (body as { body?: unknown }).body : null;
  if (typeof message !== "string") return NextResponse.json({ error: "메시지 형식이 올바르지 않습니다." }, { status: 400 });
  const normalized = message.trim();
  if (!normalized || Array.from(normalized).length > 2000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(normalized)) {
    return NextResponse.json({ error: "메시지는 1~2,000자 이내로 입력해 주세요." }, { status: 400 });
  }

  const now = new Date().toISOString();
  const messageId = randomUUID();
  context.database.prepare(`
    INSERT INTO conversation_messages (id, conversation_id, sender_user_id, body, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(messageId, id, context.user.id, normalized, now);
  context.database.prepare("UPDATE conversations SET updated_at = ? WHERE id = ?").run(now, id);
  return NextResponse.json({
    message: { id: messageId, senderUserId: context.user.id, body: normalized, createdAt: now, mine: true, read: false },
  }, { status: 201 });
}
