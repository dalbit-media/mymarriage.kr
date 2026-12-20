import { NextResponse } from "next/server";
import { getDatabase } from "../../../lib/database";
import { firstProfileSelection, toBrowseProfile } from "../../../lib/profile-format";
import { getMembershipStatus } from "../../../lib/membership";
import { ensureConversation } from "../../../lib/messaging";
import { getCurrentUser } from "../../../lib/session";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  const { active: membershipActive } = getMembershipStatus(user.id);
  const database = getDatabase();
  const savedProfiles = membershipActive ? (database.prepare(`
    SELECT profiles.user_id, profiles.data, users.created_at AS registered_at
    FROM profile_saves
    JOIN profiles ON profiles.user_id = profile_saves.profile_user_id
    JOIN users ON users.id = profiles.user_id
    WHERE profile_saves.saver_user_id = ?
    ORDER BY profile_saves.created_at DESC, profiles.user_id
  `).all(user.id) as { user_id: string; data: string; registered_at: string }[])
    .map(row => toBrowseProfile(row.user_id, JSON.parse(row.data) as Record<string, unknown>, row.registered_at)) : [];
  const interests = database.prepare(`
    SELECT interests.id, interests.sender_user_id, interests.message, interests.status, interests.created_at,
           COALESCE(json_extract(profiles.data, '$.nickname'), '익명의 인연') AS sender_name,
           COALESCE(json_extract(profiles.data, '$.role'), '회원') AS sender_role,
           COALESCE(json_extract(profiles.data, '$.age'), '') AS sender_age
    FROM interests
    JOIN users ON users.id = interests.sender_user_id
    LEFT JOIN profiles ON profiles.user_id = users.id
    WHERE interests.recipient_user_id = ?
    ORDER BY interests.created_at DESC
  `).all(user.id);
  const matches = membershipActive ? database.prepare(`
    SELECT conversations.id, conversations.created_at,
           CASE WHEN conversations.user_a_id = ? THEN conversations.user_b_id ELSE conversations.user_a_id END AS profile_id,
           COALESCE(json_extract(profiles.data, '$.nickname'), '익명의 인연') AS name,
           COALESCE(json_extract(profiles.data, '$.role'), '회원') AS role,
           COALESCE(json_extract(profiles.data, '$.age'), '') AS age,
           COALESCE(json_extract(profiles.data, '$.locations'), '[]') AS locations,
           COALESCE(json_extract(profiles.data, '$.location'), '') AS location,
           COALESCE(json_extract(profiles.data, '$.schools'), '') AS schools,
           COALESCE(json_extract(profiles.data, '$.school'), '') AS school,
           COALESCE(json_extract(profiles.data, '$.education'), '') AS education,
           COALESCE(json_extract(profiles.data, '$.industry'), '') AS industry,
           COALESCE(json_extract(profiles.data, '$.job'), '') AS job,
           COALESCE(json_extract(profiles.data, '$.bio'), '') AS bio,
           COALESCE(json_extract(profiles.data, '$.emojis'), '[]') AS emojis,
           COALESCE(json_extract(profiles.data, '$.photos[0]'), '') AS image,
           COALESCE(json_extract(profiles.data, '$.profileTheme'), '') AS profile_theme,
           COALESCE(json_extract(profiles.data, '$.personality'), '[]') AS personality,
           COALESCE(json_extract(profiles.data, '$.mbti'), '') AS mbti,
           COALESCE(json_extract(profiles.data, '$.marriageTiming'), '') AS marriage_timing,
           COALESCE(json_extract(profiles.data, '$.children'), '') AS children,
           conversations.left_by_user_id, conversations.blocked_by_user_id
    FROM conversations
    LEFT JOIN profiles ON profiles.user_id = CASE
      WHEN conversations.user_a_id = ? THEN conversations.user_b_id
      ELSE conversations.user_a_id
    END
    WHERE conversations.user_a_id = ? OR conversations.user_b_id = ?
    ORDER BY conversations.updated_at DESC
  `).all(user.id, user.id, user.id, user.id) as { id:string; created_at:string; profile_id:string; emojis:string; personality:string; locations:string; location:string; schools:string; school:string; education:string; industry:string; job:string; profile_theme:string; left_by_user_id:string|null; blocked_by_user_id:string|null }[] : [];
  return NextResponse.json({ interests, savedProfiles, matches: matches.map((match) => ({ ...match, emojis: JSON.parse(match.emojis) as string[], personality: JSON.parse(match.personality) as string[], locations:JSON.parse(match.locations) as string[], standout:firstProfileSelection(match.schools)||firstProfileSelection(match.school)||firstProfileSelection(match.industry)||firstProfileSelection(match.job)||match.education })) }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  const body = await request.json() as { id?: unknown; status?: unknown };
  const status = body.status === "accepted" || body.status === "declined" ? body.status : null;
  if (typeof body.id !== "string" || !status) return NextResponse.json({ error: "요청 형식이 올바르지 않습니다." }, { status: 400 });
  const database = getDatabase();
  const result = database.prepare("UPDATE interests SET status = ? WHERE id = ? AND recipient_user_id = ?").run(status, body.id, user.id);
  if (result.changes && status === "accepted") {
    const interest = database.prepare("SELECT sender_user_id FROM interests WHERE id = ? AND recipient_user_id = ?").get(body.id, user.id) as { sender_user_id: string } | undefined;
    if (interest) ensureConversation(database, interest.sender_user_id, user.id);
  }
  return result.changes ? NextResponse.json({ id: body.id, status }) : NextResponse.json({ error: "관심 정보를 찾을 수 없습니다." }, { status: 404 });
}