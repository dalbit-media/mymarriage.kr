import { NextResponse } from "next/server";
import { getDatabase } from "../../../lib/database";
import { getDailyViewBaseline, getLiveUserBaseline } from "../../../lib/engagement-baselines";

const liveWindowMs = 60_000;
const validVisitorId = /^[a-zA-Z0-9_-]{8,100}$/;

function koreanDay(date = new Date()) {
  return new Date(date.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function getStats(path: string) {
  const database = getDatabase();
  const day = koreanDay();
  const cutoff = new Date(Date.now() - liveWindowMs).toISOString();
  const dailyRow = database.prepare("SELECT COALESCE(SUM(views), 0) AS views FROM page_daily_views WHERE day = ?").get(day) as { views: number };
  const liveRow = database.prepare("SELECT COUNT(*) AS users FROM page_presence WHERE path = ? AND last_seen >= ?").get(path, cutoff) as { users: number };
  const organicViews = Number(dailyRow.views);
  const organicLiveUsers = Number(liveRow.users);
  const baselineViews = getDailyViewBaseline(day);
  const baselineLiveUsers = getLiveUserBaseline(path, day);
  return {
    dailyViews: organicViews + baselineViews,
    liveUsers: organicLiveUsers + baselineLiveUsers,
    organicViews,
    baselineViews,
    organicLiveUsers,
    baselineLiveUsers,
  };
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { action?: "view" | "heartbeat"; path?: string; visitorId?: string } | null;
  if (!body?.action || !body.path?.startsWith("/") || body.path.length > 200 || !body.visitorId || !validVisitorId.test(body.visitorId)) {
    return NextResponse.json({ error: "잘못된 트래픽 요청입니다." }, { status: 400 });
  }
  const database = getDatabase();
  const now = new Date().toISOString();
  if (body.action === "view") {
    database.prepare("INSERT INTO page_daily_views (day, path, views) VALUES (?, ?, 1) ON CONFLICT(day, path) DO UPDATE SET views = views + 1").run(koreanDay(), body.path);
  } else if (body.action !== "heartbeat") {
    return NextResponse.json({ error: "지원하지 않는 요청입니다." }, { status: 400 });
  }
  database.prepare("INSERT INTO page_presence (visitor_id, path, last_seen) VALUES (?, ?, ?) ON CONFLICT(visitor_id, path) DO UPDATE SET last_seen = excluded.last_seen").run(body.visitorId, body.path, now);
  database.prepare("DELETE FROM page_presence WHERE last_seen < ?").run(new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());
  return NextResponse.json(getStats(body.path));
}