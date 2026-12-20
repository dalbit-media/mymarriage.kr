import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import Link from "next/link";
import SiteHeader from "../../site-header";
import { getSiteUrl, siteName } from "../../site-config";
import { socialMetadata } from "../../social-preview";
import ShareButton from "../../share-button";
import StoryEngagement from "../story-engagement";
import { getFollowUpFaqs } from "../story-follow-up-faqs";
import { getStoryGuide } from "../story-guides";
import { getStage, getStory, stories } from "../stories-data";
import styles from "../stories.module.css";

export const dynamicParams = false;

export function generateStaticParams() {
  return stories.map((story) => ({ slug: story.slug }));
}

export async function generateMetadata({ params }:PageProps<"/marriage-stories/[slug]">):Promise<Metadata> {
  const { slug } = await params;
  const story = getStory(slug);
  if (!story) return {};
  const url = `/marriage-stories/${story.slug}`;
  const social = socialMetadata({ title: story.title, description: story.description, path: url, imagePath: `${url}/opengraph-image` });
  return {
    title: `${story.title} | 결혼 이야기`,
    description: story.description,
    keywords: story.keywords,
    authors: [{ name: `${siteName} 편집팀` }],
    alternates: { canonical: url },
    ...social,
    openGraph: {
      ...social.openGraph,
      type: "article",
      publishedTime: story.publishedAt,
      modifiedTime: story.updatedAt,
      section: getStage(story.stage).label,
      tags: story.keywords,
    },
  };
}

export default async function StoryPage({ params }:PageProps<"/marriage-stories/[slug]">) {
  const { slug } = await params;
  const story = getStory(slug);
  if (!story) notFound();
  const stage = getStage(story.stage);
  const guide = getStoryGuide(story.slug);
  const faqs = [...story.faqs, ...getFollowUpFaqs(story.slug)];
  const related = [...stories.filter((item) => item.stage === story.stage && item.slug !== story.slug), ...stories.filter((item) => item.stage !== story.stage)].slice(0, 3);
  const siteUrl = getSiteUrl();
  const articleUrl = `${siteUrl}/marriage-stories/${story.slug}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BlogPosting",
        "@id": `${articleUrl}#article`,
        headline: story.title,
        description: story.description,
        image: [story.image],
        datePublished: story.publishedAt,
        dateModified: story.updatedAt,
        inLanguage: "ko-KR",
        mainEntityOfPage: articleUrl,
        keywords: story.keywords.join(", "),
        articleSection: stage.label,
        author: { "@type": "Organization", name: `${siteName} 편집팀`, url: siteUrl },
        publisher: { "@type": "Organization", name: siteName, url: siteUrl },
      },
      {
        "@type": "FAQPage",
        mainEntity: faqs.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: { "@type": "Answer", text: faq.answer },
        })),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "홈", item: siteUrl },
          { "@type": "ListItem", position: 2, name: "결혼 이야기", item: `${siteUrl}/marriage-stories` },
          { "@type": "ListItem", position: 3, name: story.title, item: articleUrl },
        ],
      },
    ],
  };

  return <div className={styles.articlePage}>
    <SiteHeader />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    <main>
      <header className={styles.articleHero}>
        <nav className={styles.breadcrumb} aria-label="경로"><Link href="/">홈</Link><span>/</span><Link href="/marriage-stories">결혼 이야기</Link><span>/</span><span>{stage.label}</span></nav>
        <p className={styles.eyebrow}>{stage.label} · MARRIAGE STORIES</p>
        <h1>{story.title}</h1>
        <p className={styles.articleDescription}>{story.description}</p>
        <div className={styles.articleMeta}><span>{story.readMinutes}분 읽기</span><span>업데이트 {story.updatedAt.replaceAll("-", ".")}</span><span>{siteName} 편집팀</span></div>
      </header>
      <div className={styles.articleLayout}>
        <article>
          <Image className={styles.articleImage} src={story.image} alt={story.imageAlt} width={1400} height={788} priority />
          <p className={styles.lead}>{story.intro}</p>
          {story.sections.map((section) => <section className={styles.articleSection} key={section.heading}><h2>{section.heading}</h2>{section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}</section>)}
          {guide&&<section className={styles.guide}><header><span>IN-DEPTH GUIDE</span><h2>{guide.title}</h2><p>{guide.intro}</p></header><ol>{guide.items.map((item)=><li key={item.heading}><h3>{item.heading}</h3><p>{item.body}</p></li>)}</ol><p className={styles.guideClosing}>{guide.closing}</p></section>}
          <section className={styles.checklist}><h2>바로 확인할 체크리스트</h2><ul>{story.checklist.map((item) => <li key={item}>{item}</li>)}</ul></section>
          <section className={styles.faq}><h2>자주 묻는 질문 {faqs.length}가지</h2>{faqs.map((faq) => <div className={styles.faqItem} key={faq.question}><h3>{faq.question}</h3><p>{faq.answer}</p></div>)}</section>
          <ShareButton title={story.title} description={story.description} path={`/marriage-stories/${story.slug}`} image={`/marriage-stories/${story.slug}/opengraph-image`} label="이 글 공유하기" />
          <StoryEngagement slug={story.slug} />
        </article>
        <aside className={styles.aside}>
          <span className={styles.asideLabel}>이 글의 단계</span><p><strong>{stage.label}</strong><br />{stage.description}</p>
          <span className={styles.asideLabel}>이어서 읽기</span>
          {related.map((item) => <Link href={`/marriage-stories/${item.slug}`} key={item.slug}>{item.title}</Link>)}
        </aside>
      </div>
      <section className={styles.related}><h2>다음 결혼 이야기</h2><div className={styles.relatedGrid}>{related.map((item) => <Link className={styles.relatedCard} href={`/marriage-stories/${item.slug}`} key={item.slug}><small>{getStage(item.stage).label} · {item.readMinutes}분</small><h3>{item.title}</h3></Link>)}</div></section>
    </main>
  </div>;
}
