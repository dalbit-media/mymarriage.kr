import { NextResponse } from "next/server";
import { getDatabase } from "../../../lib/database";
import { getCurrentUser } from "../../../lib/session";
import { isProfileCoverColor, isProfileCoverStyle } from "../../profile-cover";
import { isProfileTheme } from "../../profile-theme";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  const row = getDatabase().prepare("SELECT data, updated_at FROM profiles WHERE user_id = ?").get(user.id) as { data: string; updated_at: string } | undefined;
  return NextResponse.json({ user, profile: row ? JSON.parse(row.data) : null, updatedAt: row?.updated_at ?? null });
}

export async function PUT(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  let profile: unknown;
  try { profile = await request.json(); } catch { return NextResponse.json({ error: "프로필 형식이 올바르지 않습니다." }, { status: 400 }); }
  if (!profile || typeof profile !== "object" || Array.isArray(profile)) return NextResponse.json({ error: "프로필 형식이 올바르지 않습니다." }, { status: 400 });
  const profileFields = profile as Record<string, unknown>;
  // Keep older clients compatible without persisting retired stock-photo choices.
  delete profileFields.placeholderPhotoId;
  if ("coverStyle" in profileFields && profileFields.coverStyle !== "" && !isProfileCoverStyle(profileFields.coverStyle)) return NextResponse.json({ error: "커버 디자인이 올바르지 않습니다." }, { status: 400 });
  if ("coverColor" in profileFields && profileFields.coverColor !== "" && !isProfileCoverColor(profileFields.coverColor)) return NextResponse.json({ error: "커버 색상이 올바르지 않습니다." }, { status: 400 });
  if ("profileTheme" in profileFields && profileFields.profileTheme !== "" && !isProfileTheme(profileFields.profileTheme)) return NextResponse.json({ error: "프로필 스타일이 올바르지 않습니다." }, { status: 400 });
  if ("coverPhoto" in profileFields && (typeof profileFields.coverPhoto !== "string" || profileFields.coverPhoto.length > 650_000 || (profileFields.coverPhoto !== "" && !/^data:image\/(?:jpeg|png|webp);base64,/.test(profileFields.coverPhoto)))) return NextResponse.json({ error: "커버 사진 형식이 올바르지 않습니다." }, { status: 400 });
  const serialized = JSON.stringify(profile);
  if (serialized.length > 1_000_000) return NextResponse.json({ error: "프로필 사진 용량이 너무 큽니다." }, { status: 413 });
  const updatedAt = new Date().toISOString();
  getDatabase().prepare("INSERT INTO profiles (user_id, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at").run(user.id, serialized, updatedAt);
  return NextResponse.json({ profile, updatedAt });
}