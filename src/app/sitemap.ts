import type { MetadataRoute } from "next";
import { getSiteUrl } from "./site-config";
import { stories } from "./marriage-stories/stories-data";

export default function sitemap():MetadataRoute.Sitemap {
  const siteUrl=getSiteUrl();
  const latestStoryUpdate=stories.reduce((latest,story)=>story.updatedAt>latest?story.updatedAt:latest,"2026-08-06");
  const corePages:MetadataRoute.Sitemap = [
    { url: siteUrl, lastModified: latestStoryUpdate, changeFrequency: "weekly", priority: 1 },
    { url: `${siteUrl}/marriage-stories`, lastModified: latestStoryUpdate, changeFrequency: "weekly", priority: .9 },
    { url: `${siteUrl}/online-fair`, lastModified: "2026-08-06", changeFrequency: "weekly", priority: .8 },
    { url: `${siteUrl}/ir`, lastModified: "2026-12-19", changeFrequency: "monthly", priority: .6 },
    { url: `${siteUrl}/partner`, lastModified: "2026-12-20", changeFrequency: "monthly", priority: .7 },
  ];
  return [...corePages, ...stories.map((story) => ({
    url: `${siteUrl}/marriage-stories/${story.slug}`,
    lastModified: story.updatedAt,
    changeFrequency: "monthly" as const,
    priority: .75,
    images: [story.image],
  }))];
}
