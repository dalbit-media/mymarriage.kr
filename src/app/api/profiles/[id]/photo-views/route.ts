import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabase } from "../../../../../lib/database";
import { getMembershipStatus } from "../../../../../lib/membership";
import { getCurrentUser } from "../../../../../lib/session";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: RouteContext) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (user.id !== id && !getMembershipStatus(user.id).active) {
    return NextResponse.json({ error: "멤버십 회원만 프로필 사진을 열람할 수 있습니다." }, { status: 403 });
  }

  const body = await request.json().catch(() => null) as { photoIndex?: unknown } | null;
  const photoIndex = body?.photoIndex;
  if (typeof photoIndex !== "number" || !Number.isInteger(photoIndex) || photoIndex < 0 || photoIndex > 2) {
    return NextResponse.json({ error: "사진 정보가 올바르지 않습니다." }, { status: 400 });
  }

  const database = getDatabase();
  const row = database.prepare("SELECT data FROM profiles WHERE user_id = ?").get(id) as { data: string } | undefined;
  if (!row) return NextResponse.json({ error: "프로필을 찾을 수 없습니다." }, { status: 404 });
  if (user.id === id) return NextResponse.json({ recorded: false });

  const profile = JSON.parse(row.data) as { photos?: unknown };
  const photo = Array.isArray(profile.photos) ? profile.photos[photoIndex] : undefined;
  if (typeof photo !== "string" || !photo) {
    return NextResponse.json({ error: "사진을 찾을 수 없습니다." }, { status: 404 });
  }

  const now = new Date();
  const result = database.prepare(`
    INSERT OR IGNORE INTO profile_photo_views (profile_user_id, viewer_user_id, photo_key, day, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, user.id, createHash("sha256").update(photo).digest("hex"), now.toISOString().slice(0, 10), now.toISOString());
  return NextResponse.json({ recorded: result.changes > 0 });
}
