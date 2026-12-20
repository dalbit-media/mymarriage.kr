import { renderSocialPreview, socialImageSize } from "../social-preview";
import { seedAds } from "./fair-data";

export const alt = "나의결혼 온라인 박람회 · 웨딩 파트너를 비교하고 직접 연결";
export const size = socialImageSize;
export const contentType = "image/png";

export default function Image() {
  return renderSocialPreview({
    title: "온라인 박람회",
    description: "웨딩홀부터 스드메, 신혼여행까지. 결혼을 만드는 모든 사람을 한곳에서 비교하고 직접 연락하세요.",
    label: "ONLINE WEDDING FAIR",
    image: seedAds[2].image,
    note: `${seedAds.length}개 업체 · 직접 비교하고 연락`,
    dark: true,
  });
}
