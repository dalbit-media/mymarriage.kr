import { NextResponse } from "next/server";
import { getDatabase } from "../../../lib/database";
import { getMembershipStatus } from "../../../lib/membership";
import { toBrowseProfile } from "../../../lib/profile-format";
import { getCurrentUser } from "../../../lib/session";

type ProfileData = Record<string, unknown>;

const text = (value: unknown) => typeof value === "string" ? value : "";
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (!getMembershipStatus(user.id).active) return NextResponse.json({ error: "멤버십 회원만 프로필을 둘러볼 수 있습니다." }, { status: 403 });

  const database = getDatabase();
  const ownProfile = database.prepare("SELECT data FROM profiles WHERE user_id = ?").get(user.id) as { data: string } | undefined;
  const ownRole = ownProfile ? text((JSON.parse(ownProfile.data) as ProfileData).role) : "";
  const oppositeRole = ownRole === "예비 신랑" ? "예비 신부" : ownRole === "예비 신부" ? "예비 신랑" : null;
  if (!oppositeRole) return NextResponse.json({ profiles: [], oppositeRole: null });

  const rows = database.prepare(`
    SELECT profiles.user_id, profiles.data, users.created_at AS registered_at
    FROM profiles
    JOIN users ON users.id = profiles.user_id
    WHERE user_id != ?
    ORDER BY users.created_at DESC
  `).all(user.id) as { user_id: string; data: string; registered_at: string }[];
  const profiles = rows
    .map(row => ({ row, profile: JSON.parse(row.data) as ProfileData }))
    .filter(({ profile }) => profile.role === oppositeRole)
    .map(({ row, profile }) => toBrowseProfile(row.user_id, profile, row.registered_at));

  return NextResponse.json({ profiles, oppositeRole }, { headers: { "Cache-Control": "no-store" } });
}
