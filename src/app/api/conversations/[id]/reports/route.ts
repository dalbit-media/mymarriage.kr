import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabase } from "../../../../../lib/database";
import { getConversationForUser } from "../../../../../lib/messaging";
import { getMembershipStatus } from "../../../../../lib/membership";
import { getCurrentUser } from "../../../../../lib/session";

type RouteContext = { params: Promise<{ id: string }> };
const reportReasons = new Set(["spam", "harassment", "inappropriate", "impersonation", "other"]);

export async function POST(request: Request, { params }: RouteContext) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (!getMembershipStatus(user.id).active) return NextResponse.json({ error: "멤버십 회원만 신고할 수 있습니다." }, { status: 403 });
  const database = getDatabase();
  const conversation = getConversationForUser(database, id, user.id);
  if (!conversation) return NextResponse.json({ error: "대화를 찾을 수 없습니다." }, { status: 404 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "신고 내용 형식이 올바르지 않습니다." }, { status: 400 });
  }
  const input = body && typeof body === "object" && !Array.isArray(body) ? body as { reason?: unknown; details?: unknown } : null;
  if (!input || typeof input.reason !== "string" || !reportReasons.has(input.reason)) {
    return NextResponse.json({ error: "신고 사유를 선택해 주세요." }, { status: 400 });
  }
  if (input.details !== undefined && typeof input.details !== "string") {
    return NextResponse.json({ error: "신고 내용 형식이 올바르지 않습니다." }, { status: 400 });
  }
  const details = typeof input.details === "string" ? input.details.trim() : "";
  if (Array.from(details).length > 1000) return NextResponse.json({ error: "상세 내용은 1,000자 이내로 입력해 주세요." }, { status: 400 });
  if (database.prepare("SELECT 1 FROM conversation_reports WHERE conversation_id = ? AND reporter_user_id = ?").get(id, user.id)) {
    return NextResponse.json({ error: "이미 신고가 접수된 대화입니다." }, { status: 409 });
  }

  const reportedUserId = conversation.user_a_id === user.id ? conversation.user_b_id : conversation.user_a_id;
  const now = new Date().toISOString();
  let transactionStarted = false;
  try {
    database.exec("BEGIN IMMEDIATE");
    transactionStarted = true;
    if (database.prepare("SELECT 1 FROM conversation_reports WHERE conversation_id = ? AND reporter_user_id = ?").get(id, user.id)) {
      database.exec("ROLLBACK");
      transactionStarted = false;
      return NextResponse.json({ error: "이미 신고가 접수된 대화입니다." }, { status: 409 });
    }
    database.prepare(`
      INSERT INTO conversation_reports (id, conversation_id, reporter_user_id, reported_user_id, reason, details, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(randomUUID(), id, user.id, reportedUserId, input.reason, details, now);
    database.prepare(`
      UPDATE conversations
      SET blocked_by_user_id = ?, left_by_user_id = ?, left_at = ?, updated_at = ?
      WHERE id = ?
    `).run(user.id, user.id, now, now, id);
    database.exec("COMMIT");
    transactionStarted = false;
  } catch (error) {
    if (transactionStarted) database.exec("ROLLBACK");
    console.error("Could not save conversation report", error);
    return NextResponse.json({ error: "신고를 접수하지 못했습니다." }, { status: 500 });
  }
  return NextResponse.json({ reported: true, blocked: true }, { status: 201 });
}
