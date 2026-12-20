import { notFound } from "next/navigation";
import { renderSocialPreview, socialImageSize } from "../../social-preview";
import { getStage, getStory, stories } from "../stories-data";

export const alt = "나의결혼 결혼 이야기 · 글 제목과 대표 이미지";
export const size = socialImageSize;
export const contentType = "image/png";
export const dynamicParams = false;

export function generateStaticParams() {
  return stories.map(story => ({ slug: story.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const story = getStory(slug);
  if (!story) notFound();
  return renderSocialPreview({
    title: story.title,
    description: story.description,
    label: `결혼 이야기 · ${getStage(story.stage).label}`,
    image: story.image,
    note: `${story.readMinutes}분 읽기 · 단계별 결혼 가이드`,
  });
}
