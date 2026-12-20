import "server-only";

import { getRuntimeSetting } from "../lib/runtime-settings";

export function getSiteUrl() {
  const configuredUrl = getRuntimeSetting("NEXT_PUBLIC_SITE_URL").trim();
  const productionHost = getRuntimeSetting("VERCEL_PROJECT_PRODUCTION_URL").trim();
  return (configuredUrl || (productionHost ? `https://${productionHost}` : "https://nauigyeol.kr")).replace(/\/$/, "");
}

export const siteName = "나의결혼";
export const siteDescription = "주요 결혼정보회사보다 90% 이상 합리적인 비용으로, 크고 검증된 회원 풀에서 회원끼리 직접 만나는 C2C 결혼 매칭 서비스.";

export const company = {
	legalName: "나의결혼 주식회사",
	representative: "김나의",
	registrationNumber: "123-45-67890",
	mailOrderNumber: "2026-서울성동-0123",
	address: "서울특별시 성동구 아차산로 00, 0층 (성수동2가)",
	telephone: "02-1234-5678",
	email: "contact@nauigyeol.kr",
} as const;
