import type { Metadata } from "next";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import ResponsiveImage from "../responsive-image";
import SiteHeader from "../site-header";
import { getSiteUrl } from "../site-config";
import { socialMetadata } from "../social-preview";
import ShareButton from "../share-button";
import { getStage, stories, storyStages } from "./stories-data";
import styles from "./stories.module.css";

export const metadata: Metadata = {
  title: "결혼 이야기 | 만남부터 결혼생활까지 단계별 가이드",
  description: "인연 찾기, 연애, 결혼 준비, 상견례, 결혼식, 신혼여행과 신혼생활까지 한국 커플을 위한 현실적인 결혼 가이드 20편을 만나보세요.",
  keywords: ["결혼", "결혼 준비", "연애", "소개팅", "상견례", "결혼식", "신혼생활", "부부관계"],
  alternates: { canonical: "/marriage-stories" },
  ...socialMetadata({
    title: "결혼 이야기 | 나의결혼",
    description: "좋은 만남에서 오래 함께 사는 법까지, 결혼의 모든 단계를 위한 현실적인 이야기.",
    path: "/marriage-stories",
    imagePath: "/marriage-stories/opengraph-image",
  }),
};

export default function MarriageStoriesPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "결혼 이야기",
    description: metadata.description,
    inLanguage: "ko-KR",
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: stories.length,
      itemListElement: stories.map((story, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: story.title,
        url: `${getSiteUrl()}/marriage-stories/${story.slug}`,
      })),
    },
  };

  return <div className={styles.page}>
    <SiteHeader />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    <main>
      <section className={styles.hero}>
        <div><p className={styles.eyebrow}>MARRIAGE STORIES</p><h1>결혼 이야기</h1></div>
        <div className={styles.heroCopy}><p>좋은 사람을 찾는 순간부터 오래 함께 사는 날들까지. 결혼의 선택 앞에서 실제로 도움이 되는 질문과 대화를 단계별로 담았습니다.</p><strong>10개의 단계 · {stories.length}개의 깊이 있는 이야기</strong></div>
      </section>
      <div className={styles.collectionShare}><ShareButton title="결혼 이야기 | 나의결혼" description="좋은 만남에서 오래 함께 사는 법까지, 결혼의 모든 단계를 위한 현실적인 이야기." path="/marriage-stories" image="/marriage-stories/opengraph-image" label="이야기 공유하기" /></div>
      <nav className={styles.stageNav} aria-label="결혼 단계별 이야기">
        {storyStages.map((stage, index) => <a href={`#${stage.id}`} key={stage.id}>{String(index + 1).padStart(2, "0")} {stage.label}</a>)}
      </nav>
      <div className={styles.content}>
        {storyStages.map((stage, index) => {
          const stageStories = stories.filter((story) => story.stage === stage.id);
          return <section className={styles.stage} id={stage.id} key={stage.id}>
            <div className={styles.stageHeading}><span className={styles.stageNumber}>{String(index + 1).padStart(2, "0")}</span><h2>{stage.label}</h2><p>{stage.description}</p></div>
            <div className={styles.storyGrid}>
              {stageStories.map((story) => <article className={styles.storyCard} key={story.slug}>
                <div className={styles.storyImage}><ResponsiveImage src={story.image} alt={story.imageAlt} sizes="(max-width: 560px) calc(100vw - 36px), (max-width: 820px) 38vw, (max-width: 1100px) 43vw, 20vw" /></div>
                <div className={styles.storyBody}>
                  <div className={styles.storyMeta}><span>{getStage(story.stage).label}</span><span>{story.readMinutes}분 읽기</span></div>
                  <h3><Link href={`/marriage-stories/${story.slug}`}>{story.title}</Link></h3>
                  <p>{story.description}</p>
                  <Link className={styles.readLink} href={`/marriage-stories/${story.slug}`}>이야기 읽기 <ArrowUpRight aria-hidden="true" /></Link>
                </div>
              </article>)}
            </div>
          </section>;
        })}
      </div>
    </main>
  </div>;
}
