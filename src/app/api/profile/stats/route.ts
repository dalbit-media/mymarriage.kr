import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabase } from "../../../../lib/database";
import { getCurrentUser } from "../../../../lib/session";

type ProfileData = { photos?: unknown };

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const database = getDatabase();
  const profile = database.prepare("SELECT data FROM profiles WHERE user_id = ?").get(user.id) as { data: string } | undefined;
  if (!profile) return NextResponse.json({ error: "프로필을 찾을 수 없습니다." }, { status: 404 });

  const now = Date.now();
  const since = new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();
  const previousSince = new Date(now - 60 * 24 * 60 * 60 * 1000).toISOString();
  const until = new Date(now).toISOString();
  const profilePath = `/profiles/${user.id}`;
  const views = database.prepare(`
    SELECT COUNT(*) AS total_views,
      COUNT(DISTINCT user_id) AS unique_visitors,
      COUNT(DISTINCT CASE WHEN created_at >= ? THEN user_id END) AS recent_visitors
    FROM telemetry_events
    WHERE event = 'page_view'
      AND json_extract(metadata, '$.path') = ?
      AND user_id IS NOT NULL
      AND user_id <> ?
  `).get(since, profilePath, user.id) as { total_views: number; unique_visitors: number; recent_visitors: number };
  const saves = database.prepare(`
    SELECT COUNT(*) AS total,
      COUNT(CASE WHEN created_at >= ? THEN 1 END) AS recent
    FROM profile_saves
    WHERE profile_user_id = ?
  `).get(since, user.id) as { total: number; recent: number };
  const receivedInterests = database.prepare("SELECT COUNT(*) AS total FROM interests WHERE recipient_user_id = ?").get(user.id) as { total: number };
  const photoCounts = database.prepare(`
    SELECT photo_key,
      COUNT(DISTINCT viewer_user_id) AS views,
      COUNT(DISTINCT CASE WHEN created_at >= ? AND created_at < ? THEN viewer_user_id END) AS recent_views,
      COUNT(DISTINCT CASE WHEN created_at >= ? AND created_at < ? THEN viewer_user_id END) AS previous_views
    FROM profile_photo_views
    WHERE profile_user_id = ?
    GROUP BY photo_key
  `).all(since, until, previousSince, since, user.id) as { photo_key: string; views: number; recent_views: number; previous_views: number }[];
  const photos = JSON.parse(profile.data) as ProfileData;
  const photoSources = Array.isArray(photos.photos) ? photos.photos.filter((photo): photo is string => typeof photo === "string" && photo.length > 0) : [];
  const countsByKey = new Map(photoCounts.map((photo) => [photo.photo_key, photo]));

  return NextResponse.json({
    totalViews: Number(views.total_views),
    uniqueVisitors: Number(views.unique_visitors),
    recentVisitors: Number(views.recent_visitors),
    saves: Number(saves.total),
    recentSaves: Number(saves.recent),
    receivedInterests: Number(receivedInterests.total),
    photos: photoSources.map((source, index) => {
      const photo = countsByKey.get(createHash("sha256").update(source).digest("hex"));
      return { index, views: Number(photo?.views ?? 0), recentViews: Number(photo?.recent_views ?? 0), previousViews: Number(photo?.previous_views ?? 0) };
    }),
  });
}
