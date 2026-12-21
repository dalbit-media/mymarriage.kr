import "server-only";

import { getDatabase } from "./database";

export const runtimeSettingDefinitions = [
  { key: "NEXT_PUBLIC_SITE_URL", label: "사이트 기본 URL", group: "일반", secret: false, defaultValue: "", description: "파트너 링크와 사이트 주소에 사용합니다. 프로토콜을 포함해 입력하세요." },
  { key: "VERCEL_PROJECT_PRODUCTION_URL", label: "배포 기본 호스트", group: "일반", secret: false, defaultValue: "", description: "사이트 기본 URL이 없을 때 사용할 호스트입니다. 프로토콜 없이 입력하세요." },
  { key: "NEXT_PUBLIC_GOOGLE_ANALYTICS_ID", label: "Google Analytics ID", group: "일반", secret: false, defaultValue: "", description: "예: G-XXXXXXXXXX. 비워두면 분석 스크립트를 사용하지 않습니다." },
  { key: "GOOGLE_SITE_VERIFICATION", label: "Google Search Console 인증", group: "일반", secret: false, defaultValue: "", description: "Search Console에서 받은 인증 토큰입니다." },
  { key: "NEXT_PUBLIC_KAKAO_CHANNEL_URL", label: "카카오 채널 URL", group: "일반", secret: false, defaultValue: "", description: "서비스 문의에 사용할 카카오 채널 주소입니다." },
  { key: "ENGAGEMENT_BASELINES_ENABLED", label: "기본 참여 수치", group: "일반", secret: false, defaultValue: "true", description: "샘플 조회·좋아요 기준 수치를 표시할지 선택합니다." },
  { key: "ADMIN_IDENTIFIERS", label: "추가 관리자 식별자", group: "접근 제어", secret: false, defaultValue: "", description: "이메일 또는 전화번호를 쉼표로 구분합니다. 최초 가입 관리자는 별도로 유지됩니다." },
  { key: "AD_MANAGER_IDENTIFIERS", label: "광고 운영자 식별자", group: "접근 제어", secret: false, defaultValue: "", description: "Ad Management에 접근할 이메일 또는 전화번호를 쉼표로 구분합니다." },
  { key: "TELEMETRY_HASH_SALT", label: "텔레메트리 해시 솔트", group: "접근 제어", secret: true, defaultValue: "", description: "네트워크 지문 해싱용 무작위 문자열입니다." },
  { key: "KAKAO_CLIENT_ID", label: "카카오 Client ID", group: "소셜 로그인", secret: false, defaultValue: "", description: "카카오 개발자 콘솔의 REST API 키입니다." },
  { key: "KAKAO_CLIENT_SECRET", label: "카카오 Client Secret", group: "소셜 로그인", secret: true, defaultValue: "", description: "카카오 OAuth client secret입니다." },
  { key: "NAVER_CLIENT_ID", label: "네이버 Client ID", group: "소셜 로그인", secret: false, defaultValue: "", description: "네이버 로그인 애플리케이션의 client ID입니다." },
  { key: "NAVER_CLIENT_SECRET", label: "네이버 Client Secret", group: "소셜 로그인", secret: true, defaultValue: "", description: "네이버 OAuth client secret입니다." },
  { key: "GOOGLE_CLIENT_ID", label: "Google Client ID", group: "소셜 로그인", secret: false, defaultValue: "", description: "Google OAuth client ID입니다." },
  { key: "GOOGLE_CLIENT_SECRET", label: "Google Client Secret", group: "소셜 로그인", secret: true, defaultValue: "", description: "Google OAuth client secret입니다." },
  { key: "APPLE_CLIENT_ID", label: "Apple Client ID", group: "소셜 로그인", secret: false, defaultValue: "", description: "Apple 로그인 서비스 ID입니다." },
  { key: "APPLE_CLIENT_SECRET", label: "Apple Client Secret JWT", group: "소셜 로그인", secret: true, defaultValue: "", description: "Apple에서 생성한 client-secret JWT입니다." },
  { key: "NEXT_PUBLIC_TOSS_CLIENT_KEY", label: "Toss Payments Client Key", group: "결제", secret: false, defaultValue: "", description: "Toss 개발자센터의 테스트 또는 라이브 client key입니다." },
  { key: "TOSS_PAYMENTS_SECRET_KEY", label: "Toss Payments Secret Key", group: "결제", secret: true, defaultValue: "", description: "결제 승인·조회에 사용하는 서버 전용 secret key입니다." },
  { key: "SUPPORT_ENABLED", label: "고객지원 챗봇", group: "고객지원", secret: false, defaultValue: "true", description: "사이트 전체에서 고객지원 위젯을 표시합니다." },
  { key: "SUPPORT_OPEN_CHAT_URL", label: "커뮤니티 오픈채팅 URL", group: "고객지원", secret: false, defaultValue: "", description: "답변이 부족할 때 안내할 공개 커뮤니티 오픈채팅의 https 주소입니다. 운영팀이 직접 관리하는 대화방만 입력하세요." },
  { key: "SUPPORT_FREE_DAILY_LIMIT", label: "무료 일일 질문 수", group: "고객지원", secret: false, defaultValue: "5", description: "비회원은 기기별, 무료 회원은 계정별 일일 질문 수입니다. 한국 시간 자정에 초기화됩니다." },
  { key: "SUPPORT_AI_ENABLED", label: "외부 AI 보조 답변", group: "고객지원", secret: false, defaultValue: "false", description: "등록된 답변이 없을 때만 OpenRouter를 사용합니다. 질문 원문이 아닌 정해진 주제와 공개 안내만 보냅니다." },
  { key: "OPENROUTER_API_KEY", label: "OpenRouter API Key", group: "고객지원", secret: true, defaultValue: "", description: "서버 전용 키입니다. 비용 제한을 설정한 키를 사용하고 가능하면 환경 변수로 보관하세요." },
  { key: "OPENROUTER_MODEL", label: "OpenRouter 모델", group: "고객지원", secret: false, defaultValue: "upstage/solar-mini-4-5", description: "추천: upstage/solar-mini-4-5. 가격과 지원 여부를 OpenRouter에서 확인하세요." },
  { key: "SUPPORT_AI_DAILY_LIMIT", label: "AI 일일 최대 호출", group: "고객지원", secret: false, defaultValue: "30", description: "전체 방문자에 대한 하루 최대 외부 AI 요청 수입니다. 0이면 호출하지 않습니다." },
] as const;

export type RuntimeSettingKey = (typeof runtimeSettingDefinitions)[number]["key"];

export function isRuntimeSettingKey(value: string): value is RuntimeSettingKey {
  return runtimeSettingDefinitions.some((setting) => setting.key === value);
}

export function safeHttpsUrl(value:string) {
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && !url.username && !url.password ? url.toString() : null;
  } catch {
    return null;
  }
}

export function getRuntimeSetting(key: RuntimeSettingKey) {
  const database = getDatabase();
  const row = database.prepare("SELECT value FROM runtime_settings WHERE key = ?").get(key) as { value: string } | undefined;
  if (row) return row.value;
  const definition = runtimeSettingDefinitions.find((setting) => setting.key === key);
  return process.env[key] ?? definition?.defaultValue ?? "";
}

export function getAdminRuntimeSettings() {
  const stored = getDatabase().prepare("SELECT key, value FROM runtime_settings").all() as { key: string; value: string }[];
  const storedValues = new Map(stored.map(({ key, value }) => [key, value]));
  return runtimeSettingDefinitions.map((definition) => {
    const hasStoredValue = storedValues.has(definition.key);
    const environmentValue = process.env[definition.key];
    const value = hasStoredValue ? storedValues.get(definition.key) ?? "" : environmentValue ?? definition.defaultValue;
    return {
      ...definition,
      value: definition.secret ? "" : value,
      configured: Boolean(value),
      source: hasStoredValue ? "admin" : environmentValue !== undefined ? "environment" : "default",
    };
  });
}

export function getPublicRuntimeSettings() {
  return {
    googleAnalyticsId: getRuntimeSetting("NEXT_PUBLIC_GOOGLE_ANALYTICS_ID").trim(),
    kakaoChannelUrl: getRuntimeSetting("NEXT_PUBLIC_KAKAO_CHANNEL_URL").trim(),
  };
}
