import { NextResponse } from "next/server";
import { registerPartner } from "../../../lib/partner-access";
import { getCurrentUser } from "../../../lib/session";

function hasSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const url = new URL(request.url);
  const host = request.headers.get("host");
  if (!host) return origin === url.origin;

  // NextRequest normalizes loopback URLs; Host preserves the browser-facing authority.
  try {
    const target = new URL(`${url.protocol}//${host}`);
    return !target.username && !target.password && target.pathname === "/" &&
      !target.search && !target.hash && origin === target.origin;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  registerPartner(user.id);
  return NextResponse.json({ ok: true });
}
