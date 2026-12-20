import { NextResponse } from "next/server";
import { isFullAdminMode } from "../../../../../lib/admin-view";
import { getDatabase } from "../../../../../lib/database";
import { isAdmin, recordAdminAction } from "../../../../../lib/admin";
import { getCurrentUser } from "../../../../../lib/session";

type RouteContext = { params: Promise<{ id: string }> };
const reportStatuses = new Set(["reviewed", "actioned", "dismissed"]);

export async function PATCH(request: Request, { params }: RouteContext) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (!isAdmin(user) || !(await isFullAdminMode(user.id))) return NextResponse.json({ error: "관리자 권한이 필요합니다." }, { status: 403 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "신고 상태 형식이 올바르지 않습니다." }, { status: 400 });
  }
  const status = body && typeof body === "object" && !Array.isArray(body) ? (body as { status?: unknown }).status : null;
  if (typeof status !== "string" || !reportStatuses.has(status)) {
    return NextResponse.json({ error: "신고 상태가 올바르지 않습니다." }, { status: 400 });
  }

  const database = getDatabase();
  const result = database.prepare("UPDATE conversation_reports SET status = ? WHERE id = ?").run(status, id);
  if (!result.changes) return NextResponse.json({ error: "신고를 찾을 수 없습니다." }, { status: 404 });
  recordAdminAction(user.id, "conversation_report_status", "conversation_report", id, { status });
  return NextResponse.json({ id, status });
}
