import { NextResponse } from "next/server";
import { getDatabase } from "../../../../../lib/database";
import { getMembershipStatus } from "../../../../../lib/membership";
import { getCurrentUser } from "../../../../../lib/session";

type RouteContext = { params: Promise<{ id: string }> };

async function validateRequest(profileId: string) {
  const user = await getCurrentUser();
  if (!user) return { response: NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 }) };
  if (user.id === profileId) return { response: NextResponse.json({ error: "내 프로필은 저장할 수 없습니다." }, { status: 400 }) };
  if (!getMembershipStatus(user.id).active) return { response: NextResponse.json({ error: "멤버십 회원만 프로필을 저장할 수 있습니다." }, { status: 403 }) };
  const database = getDatabase();
  if (!database.prepare("SELECT 1 FROM profiles WHERE user_id = ?").get(profileId)) {
    return { response: NextResponse.json({ error: "프로필을 찾을 수 없습니다." }, { status: 404 }) };
  }
  return { database, user };
}

export async function GET(_request: Request, { params }: RouteContext) {
  const { id } = await params;
  const context = await validateRequest(id);
  if ("response" in context) return context.response;
  const saved = Boolean(context.database.prepare("SELECT 1 FROM profile_saves WHERE profile_user_id = ? AND saver_user_id = ?").get(id, context.user.id));
  return NextResponse.json({ saved }, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(_request: Request, { params }: RouteContext) {
  const { id } = await params;
  const context = await validateRequest(id);
  if ("response" in context) return context.response;
  context.database.prepare("INSERT OR IGNORE INTO profile_saves (profile_user_id, saver_user_id, created_at) VALUES (?, ?, ?)").run(id, context.user.id, new Date().toISOString());
  return NextResponse.json({ saved: true });
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const { id } = await params;
  const context = await validateRequest(id);
  if ("response" in context) return context.response;
  context.database.prepare("DELETE FROM profile_saves WHERE profile_user_id = ? AND saver_user_id = ?").run(id, context.user.id);
  return NextResponse.json({ saved: false });
}
