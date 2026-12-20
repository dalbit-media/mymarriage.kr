import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabase } from "../../../lib/database";
import { getCurrentUser } from "../../../lib/session";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  const database = getDatabase();
  database.prepare("INSERT INTO partners (user_id, code, created_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO NOTHING")
    .run(user.id, randomBytes(12).toString("base64url"), new Date().toISOString());
  return NextResponse.json({ ok: true });
}
