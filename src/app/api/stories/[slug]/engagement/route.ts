import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabase } from "../../../../../lib/database";
import { getStoryLikeBaseline, getStoryViewBaseline } from "../../../../../lib/engagement-baselines";
import { getCurrentUser } from "../../../../../lib/session";
import { getStory } from "../../../../../app/marriage-stories/stories-data";

type RouteContext = { params: Promise<{ slug: string }> };
type CommentRow = { id: string; body: string; created_at: string; nickname: string | null; likes: number; liked: number };
type ReplyRow = { id: string; comment_id: string; body: string; created_at: string; nickname: string | null };

function validClientId(clientId: unknown): clientId is string {
  return typeof clientId === "string" && /^[a-zA-Z0-9_-]{8,100}$/.test(clientId);
}

async function engagement(slug: string, clientId?: string) {
  const database = getDatabase();
  const user = await getCurrentUser();
  const views = database.prepare("SELECT views FROM story_stats WHERE slug = ?").get(slug) as { views: number } | undefined;
  const likes = database.prepare("SELECT COUNT(*) AS count FROM story_likes WHERE slug = ?").get(slug) as { count: number };
  const comments = database.prepare(`
    SELECT story_comments.id, story_comments.body, story_comments.created_at,
      COALESCE(json_extract(profiles.data, '$.nickname'), '익명의 회원') AS nickname,
      (SELECT COUNT(*) FROM story_comment_likes WHERE story_comment_likes.comment_id = story_comments.id) AS likes,
      EXISTS(SELECT 1 FROM story_comment_likes WHERE story_comment_likes.comment_id = story_comments.id AND story_comment_likes.user_id = ?) AS liked
    FROM story_comments LEFT JOIN profiles ON profiles.user_id = story_comments.user_id
    WHERE story_comments.slug = ? ORDER BY story_comments.created_at DESC LIMIT 100
  `).all(user?.id ?? "", slug) as CommentRow[];
  const replies = database.prepare(`
    SELECT story_comment_replies.id, story_comment_replies.comment_id, story_comment_replies.body, story_comment_replies.created_at,
      COALESCE(json_extract(profiles.data, '$.nickname'), '익명의 회원') AS nickname
    FROM story_comment_replies
    JOIN story_comments ON story_comments.id = story_comment_replies.comment_id
    LEFT JOIN profiles ON profiles.user_id = story_comment_replies.user_id
    WHERE story_comments.slug = ? ORDER BY story_comment_replies.created_at ASC
  `).all(slug) as ReplyRow[];
  const actorId = user ? `user:${user.id}` : clientId ? `visitor:${clientId}` : null;
  const liked = actorId ? Boolean(database.prepare("SELECT 1 FROM story_likes WHERE slug = ? AND actor_id = ?").get(slug, actorId)) : false;
  const organicViews = Number(views?.views ?? 0);
  const organicLikes = Number(likes.count);
  const viewBaseline = getStoryViewBaseline(slug);
  const likeBaseline = getStoryLikeBaseline(slug);
  return {
    views: organicViews + viewBaseline,
    likes: organicLikes + likeBaseline,
    organicViews,
    organicLikes,
    viewBaseline,
    likeBaseline,
    liked,
    authenticated: Boolean(user),
    commentCount: comments.length + replies.length,
    comments: comments.map((comment) => ({
      id: comment.id,
      body: comment.body,
      createdAt: comment.created_at,
      nickname: comment.nickname ?? "익명의 회원",
      likes: Number(comment.likes),
      liked: Boolean(comment.liked),
      replies: replies.filter((reply) => reply.comment_id === comment.id).map((reply) => ({ id: reply.id, body: reply.body, createdAt: reply.created_at, nickname: reply.nickname ?? "익명의 회원" })),
    })),
  };
}

export async function GET(request: Request, { params }: RouteContext) {
  const { slug } = await params;
  if (!getStory(slug)) return NextResponse.json({ error: "글을 찾을 수 없습니다." }, { status: 404 });
  const clientId = new URL(request.url).searchParams.get("clientId") ?? undefined;
  return NextResponse.json(await engagement(slug, validClientId(clientId) ? clientId : undefined));
}

export async function POST(request: Request, { params }: RouteContext) {
  const { slug } = await params;
  if (!getStory(slug)) return NextResponse.json({ error: "글을 찾을 수 없습니다." }, { status: 404 });
  const body = await request.json().catch(() => null) as { action?: "view" | "like" | "comment" | "comment_like" | "reply"; clientId?: string; body?: string; commentId?: string } | null;
  if (!body?.action || !validClientId(body.clientId)) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  const database = getDatabase();
  if (body.action === "view") {
    database.prepare("INSERT INTO story_stats (slug, views) VALUES (?, 1) ON CONFLICT(slug) DO UPDATE SET views = views + 1").run(slug);
  } else if (body.action === "like") {
    const user = await getCurrentUser();
    const actorId = user ? `user:${user.id}` : `visitor:${body.clientId}`;
    const existing = database.prepare("SELECT 1 FROM story_likes WHERE slug = ? AND actor_id = ?").get(slug, actorId);
    if (existing) database.prepare("DELETE FROM story_likes WHERE slug = ? AND actor_id = ?").run(slug, actorId);
    else database.prepare("INSERT INTO story_likes (slug, actor_id, created_at) VALUES (?, ?, ?)").run(slug, actorId, new Date().toISOString());
  } else if (body.action === "comment") {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "댓글을 작성하려면 로그인해 주세요." }, { status: 401 });
    const commentBody = body.body?.trim() ?? "";
    if (!commentBody || commentBody.length > 1000) return NextResponse.json({ error: "댓글은 1자 이상 1,000자 이하로 작성해 주세요." }, { status: 400 });
    database.prepare("INSERT INTO story_comments (id, slug, user_id, body, created_at) VALUES (?, ?, ?, ?, ?)").run(randomUUID(), slug, user.id, commentBody, new Date().toISOString());
  } else if (body.action === "comment_like" || body.action === "reply") {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "댓글에 반응하려면 로그인해 주세요." }, { status: 401 });
    if (typeof body.commentId !== "string" || !database.prepare("SELECT 1 FROM story_comments WHERE id = ? AND slug = ?").get(body.commentId, slug)) {
      return NextResponse.json({ error: "댓글을 찾을 수 없습니다." }, { status: 404 });
    }
    if (body.action === "comment_like") {
      const existing = database.prepare("SELECT 1 FROM story_comment_likes WHERE comment_id = ? AND user_id = ?").get(body.commentId, user.id);
      if (existing) database.prepare("DELETE FROM story_comment_likes WHERE comment_id = ? AND user_id = ?").run(body.commentId, user.id);
      else database.prepare("INSERT INTO story_comment_likes (comment_id, user_id, created_at) VALUES (?, ?, ?)").run(body.commentId, user.id, new Date().toISOString());
    } else {
      const replyBody = body.body?.trim() ?? "";
      if (!replyBody || replyBody.length > 1000) return NextResponse.json({ error: "답글은 1자 이상 1,000자 이하로 작성해 주세요." }, { status: 400 });
      database.prepare("INSERT INTO story_comment_replies (id, comment_id, user_id, body, created_at) VALUES (?, ?, ?, ?, ?)").run(randomUUID(), body.commentId, user.id, replyBody, new Date().toISOString());
    }
  } else {
    return NextResponse.json({ error: "지원하지 않는 요청입니다." }, { status: 400 });
  }
  return NextResponse.json(await engagement(slug, body.clientId));
}