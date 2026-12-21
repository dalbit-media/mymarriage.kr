import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabase } from "../../../lib/database";
import { referralCookieName, referralDurationSeconds } from "../../../lib/referrals";
import { getPromoQuote, promoCookieName } from "../../../lib/promo-codes";

export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const database = getDatabase();
  const partner = database.prepare("SELECT user_id FROM partners WHERE code = ?").get(code) as { user_id: string } | undefined;
  if (!partner) return new NextResponse("추천 링크를 찾을 수 없습니다.", { status: 404 });
  const token = randomBytes(32).toString("base64url");
  database.prepare("DELETE FROM referral_visits WHERE expires_at <= ?").run(new Date().toISOString());
  const expires = new Date(Date.now() + referralDurationSeconds * 1000);
  database.prepare("INSERT INTO referral_visits (token, partner_user_id, expires_at) VALUES (?, ?, ?)").run(token, partner.user_id, expires.toISOString());
  const response = new NextResponse(null, { status: 307, headers: { Location: "/" } });
  response.cookies.set(referralCookieName, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: process.env.NODE_ENV === "production" ? "none" : "lax", path: "/", expires });
  const promo = getPromoQuote(database, "1month", new URL(request.url).searchParams.get("promo"));
  if (promo && promo.partnerUserId === partner.user_id) {
    response.cookies.set(promoCookieName, promo.code, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires });
  } else {
    response.cookies.delete(promoCookieName);
  }
  return response;
}
