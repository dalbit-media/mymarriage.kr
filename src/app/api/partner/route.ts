import { NextResponse } from "next/server";
import { registerPartner } from "../../../lib/partner-access";
import { getCurrentUser } from "../../../lib/session";

export function OPTIONS() {
  return new NextResponse(null, { status: 403 });
}

export async function POST(request: Request) {
  // Cross-origin callers cannot send this header without the preflight rejected above.
  if (request.headers.get("x-partner-registration") !== "1") {
    return NextResponse.json({ error: "페이지를 새로고침한 뒤 파트너 등록을 다시 시도해 주세요." }, { status: 403 });
  }
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite !== null && fetchSite !== "same-origin" && fetchSite !== "none") {
    return NextResponse.json({ error: "이 페이지에서 직접 파트너 등록을 진행해 주세요." }, { status: 403 });
  }
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  registerPartner(user.id);
  return NextResponse.json({ ok: true });
}
