import { renderSocialPreview, socialImageSize } from "./social-preview";

export const alt = "나의결혼 · 좋은 인연을 부담없이 익명으로";
export const size = socialImageSize;
export const contentType = "image/png";

export default function Image() {
  return renderSocialPreview({
    title: "좋은 인연을 부담없이 익명으로",
    description: "합리적인 이용료로, 회원과 회원이 직접 만나는 C2C 결혼 매칭을 경험해 보세요.",
    label: "C2C MARRIAGE MATCHING",
    image: "https://images.pexels.com/photos/14348498/pexels-photo-14348498.jpeg?auto=compress&cs=tinysrgb&w=1200",
    note: "무료 익명 프로필 · 내 속도로 시작",
    dark: true,
  });
}
