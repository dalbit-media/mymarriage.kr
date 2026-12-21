import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { getStory } from "../../../marriage-stories/stories-data";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const type = params.get("type");
  const format = params.get("format") ?? "feed";
  if (format !== "feed" && format !== "story") return new Response("Invalid format", { status: 400 });
  const story = type === "story" ? getStory(params.get("slug") ?? "") : undefined;
  const cards = new Map([
    ["partner", { label: "PARTNER PROGRAM", title: "링크 공유로 시작하는 평생 커미션", description: "소개 고객의 유료 결제마다 기간 제한 없이 커미션이 적립됩니다." }],
    ["referral", { label: "A GOOD CONNECTION", title: "좋은 인연을 만나는 새로운 방법", description: "합리적인 비용으로 진지한 만남을 시작해 보세요." }],
    ["fair", { label: "ONLINE WEDDING FAIR", title: "결혼 준비를 한곳에서", description: "웨딩 파트너를 비교하고 직접 만나보세요." }],
    ["stories", { label: "MARRIAGE STORIES", title: "좋은 만남부터 함께하는 삶까지", description: "결혼의 모든 단계를 위한 현실적인 이야기." }],
  ]);
  const card = type === "story"
    ? story && { label: "MARRIAGE STORIES", title: story.title, description: story.description }
    : cards.get(type ?? "");
  if (!card) return new Response("Not found", { status: 404 });

  const font = await readFile(join(process.cwd(), "public", "fonts", "GowunBatang-Regular.ttf"));
  return new ImageResponse(
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: format === "story" ? "250px 100px 330px" : 80, background: "#f6f2e9", color: "#293d33", fontFamily: "Gowun Batang" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 30 }}><span>나의결혼</span><span style={{ color: "#a55c49", fontSize: 21 }}>{card.label}</span></div>
      <div style={{ display: "flex", marginTop: 140, width: 80, height: 5, background: "#a55c49" }} />
      <div style={{ display: "flex", marginTop: 54, fontSize: card.title.length > 30 ? 64 : 78, lineHeight: 1.35, wordBreak: "keep-all" }}>{card.title}</div>
      <div style={{ display: "flex", marginTop: 48, color: "#68756a", fontSize: 35, lineHeight: 1.7, wordBreak: "keep-all" }}>{card.description}</div>
      <div style={{ display: "flex", marginTop: "auto", paddingTop: 36, borderTop: "1px solid #d6d7ca", justifyContent: "space-between", color: "#6d796c", fontSize: 27 }}><span>나의결혼</span><span>좋은 인연의 시작</span></div>
    </div>,
    { width: 1080, height: format === "feed" ? 1350 : 1920, fonts: [{ name: "Gowun Batang", data: font, weight: 400, style: "normal" }], headers: { "Content-Disposition": `${params.get("preview") === "1" ? "inline" : "attachment"}; filename="naui-gyeol-instagram-${format}.png"`, "Cache-Control": "public, max-age=3600" } },
  );
}
