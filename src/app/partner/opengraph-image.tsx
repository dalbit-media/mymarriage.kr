import { renderSocialPreview, socialImageSize } from "../social-preview";

export const alt = "나의결혼 파트너 프로그램 · 링크 공유로 시작하는 평생 커미션";
export const size = socialImageSize;
export const contentType = "image/png";

export default function Image() {
  return renderSocialPreview({
    title: "링크 공유로 시작하는 파트너십",
    description: "소개 고객의 유료 결제마다 기간 제한 없이 커미션을 적립하세요.",
    label: "PARTNER PROGRAM",
    image: "https://images.pexels.com/photos/14348498/pexels-photo-14348498.jpeg?auto=compress&cs=tinysrgb&w=1200",
    note: "무료 등록 · 최소 10% 커미션",
    dark: true,
  });
}
