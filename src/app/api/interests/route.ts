import { NextResponse } from "next/server";
import { getDatabase } from "../../../lib/database";
import { getCurrentUser } from "../../../lib/session";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  const database = getDatabase();
  const interests = database.prepare(`
    SELECT interests.id, interests.message, interests.status, interests.created_at,
           COALESCE(json_extract(profiles.data, '$.nickname'), '익명의 인연') AS sender_name,
           COALESCE(json_extract(profiles.data, '$.role'), '회원') AS sender_role,
           COALESCE(json_extract(profiles.data, '$.age'), '') AS sender_age
    FROM interests
    JOIN users ON users.id = interests.sender_user_id
    LEFT JOIN profiles ON profiles.user_id = users.id
    WHERE interests.recipient_user_id = ?
    ORDER BY interests.created_at DESC
  `).all(user.id);
  const matches = database.prepare(`
    SELECT interests.id, interests.created_at,
           COALESCE(json_extract(profiles.data, '$.nickname'), '익명의 인연') AS name,
           COALESCE(json_extract(profiles.data, '$.role'), '회원') AS role,
           COALESCE(json_extract(profiles.data, '$.age'), '') AS age,
           COALESCE(json_extract(profiles.data, '$.locations'), '[]') AS locations,
           COALESCE(json_extract(profiles.data, '$.location'), '') AS location,
           COALESCE(json_extract(profiles.data, '$.school'), '') AS school,
           COALESCE(json_extract(profiles.data, '$.education'), '') AS education,
           COALESCE(json_extract(profiles.data, '$.industry'), '') AS industry,
           COALESCE(json_extract(profiles.data, '$.job'), '') AS job,
           COALESCE(json_extract(profiles.data, '$.bio'), '') AS bio,
           COALESCE(json_extract(profiles.data, '$.emojis'), '[]') AS emojis,
           COALESCE(json_extract(profiles.data, '$.photos[0]'), '') AS image,
           COALESCE(json_extract(profiles.data, '$.personality'), '[]') AS personality,
           COALESCE(json_extract(profiles.data, '$.mbti'), '') AS mbti,
           COALESCE(json_extract(profiles.data, '$.marriageTiming'), '') AS marriage_timing,
           COALESCE(json_extract(profiles.data, '$.children'), '') AS children
    FROM interests
    LEFT JOIN profiles ON profiles.user_id = CASE
      WHEN interests.sender_user_id = ? THEN interests.recipient_user_id
      ELSE interests.sender_user_id
    END
    WHERE interests.status = 'accepted'
      AND (interests.sender_user_id = ? OR interests.recipient_user_id = ?)
    ORDER BY interests.created_at DESC
  `).all(user.id, user.id, user.id) as { emojis: string; personality: string; locations:string; location:string; school:string; education:string; industry:string; job:string }[];
  return NextResponse.json({ interests, matches: matches.map((match) => ({ ...match, emojis: JSON.parse(match.emojis) as string[], personality: JSON.parse(match.personality) as string[], locations:JSON.parse(match.locations) as string[], standout:[match.school||match.education,match.industry||match.job].filter(Boolean).join(" · ") })) });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  const body = await request.json() as { id?: unknown; status?: unknown };
  const status = body.status === "accepted" || body.status === "declined" ? body.status : null;
  if (typeof body.id !== "string" || !status) return NextResponse.json({ error: "요청 형식이 올바르지 않습니다." }, { status: 400 });
  const result = getDatabase().prepare("UPDATE interests SET status = ? WHERE id = ? AND recipient_user_id = ?").run(status, body.id, user.id);
  return result.changes ? NextResponse.json({ id: body.id, status }) : NextResponse.json({ error: "관심 정보를 찾을 수 없습니다." }, { status: 404 });
}