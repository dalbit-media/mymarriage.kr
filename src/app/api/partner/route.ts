import { NextResponse } from "next/server";
import { registerPartner } from "../../../lib/partner-access";
import { getCurrentUser } from "../../../lib/session";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  registerPartner(user.id);
  return NextResponse.json({ ok: true });
}
