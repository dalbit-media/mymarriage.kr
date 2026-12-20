import { renderSocialPreview, socialImageSize } from "../social-preview";
import { stories, storyStages } from "./stories-data";

export const alt = "결혼 이야기 · 만남부터 결혼생활까지 단계별 가이드";
export const size = socialImageSize;
export const contentType = "image/png";

export default function Image() {
  return renderSocialPreview({
    title: "좋은 만남부터 오래 함께 사는 법까지",
    description: "인연 찾기, 연애, 결혼 준비와 신혼생활. 결혼의 선택 앞에서 도움이 되는 현실적인 이야기.",
    label: "결혼 이야기",
    image: stories[0].image,
    note: `${storyStages.length}개의 단계 · ${stories.length}편의 가이드`,
  });
}
