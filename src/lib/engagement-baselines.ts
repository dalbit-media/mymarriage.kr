import "server-only";

import { getRuntimeSetting } from "./runtime-settings";

function deterministicCount(key: string, minimum: number, maximum: number) {
  let hash = 2166136261;
  for (const character of key) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return minimum + ((hash >>> 0) % (maximum - minimum + 1));
}

export function getDailyViewBaseline(day: string) {
  return getRuntimeSetting("ENGAGEMENT_BASELINES_ENABLED") !== "false" ? deterministicCount(`daily:${day}`, 50, 100) : 0;
}

export function getLiveUserBaseline(path: string, day: string) {
  return getRuntimeSetting("ENGAGEMENT_BASELINES_ENABLED") !== "false" ? deterministicCount(`live:${path}:${day}`, 10, 20) : 0;
}

export function getStoryViewBaseline(slug: string) {
  return getRuntimeSetting("ENGAGEMENT_BASELINES_ENABLED") !== "false" ? deterministicCount(`story-view:${slug}`, 30, 80) : 0;
}

export function getStoryLikeBaseline(slug: string) {
  return getRuntimeSetting("ENGAGEMENT_BASELINES_ENABLED") !== "false" ? deterministicCount(`story-like:${slug}`, 10, 30) : 0;
}