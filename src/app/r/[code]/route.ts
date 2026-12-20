import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabase } from "../../../lib/database";
import { referralCookieName, referralDurationSeconds } from "../../../lib/referrals";

export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const database = getDatabase();
  const partner = database.prepare("SELECT user_id FROM partners WHERE code = ?").get(code) as { user_id: string } | undefined;
  if (!partner) return new NextResponse("추천 링크를 찾을 수 없습니다.", { status: 404 });
  const token = randomBytes(32).toString("base64url");
  database.prepare("DELETE FROM referral_visits WHERE expires_at <= ?").run(new Date().toISOString());
  const expires = new Date(Date.now() + referralDurationSeconds * 1000);
  database.prepare("INSERT INTO referral_visits (token, partner_user_id, expires_at) VALUES (?, ?, ?)").run(token, partner.user_id, expires.toISOString());
  const response = NextResponse.redirect(new URL("/", request.url));
  response.cookies.set(referralCookieName, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: process.env.NODE_ENV === "production" ? "none" : "lax", path: "/", expires });
  return response;
}
