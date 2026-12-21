import { NextResponse } from "next/server";
import { registerAdManager } from "../../../lib/ad-manager-access";
import { getCurrentUser } from "../../../lib/session";

export function OPTIONS() {
  return new NextResponse(null, { status: 403 });
}

export async function POST(request: Request) {
  if (request.headers.get("x-advertiser-registration") !== "1") {
    return NextResponse.json({ error: "페이지를 새로고침한 뒤 광고 등록을 다시 시도해 주세요." }, { status: 403 });
  }
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite !== null && fetchSite !== "same-origin" && fetchSite !== "none") {
    return NextResponse.json({ error: "이 페이지에서 직접 광고 등록을 진행해 주세요." }, { status: 403 });
  }
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  registerAdManager(user.id);
  return NextResponse.json({ ok: true });
}
