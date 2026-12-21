import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { isAdmin, recordAdminAction } from "../../../../lib/admin";
import { getDatabase } from "../../../../lib/database";
import { isTrustedMutationRequest } from "../../../../lib/mutation-request";
import { getAdminRuntimeSettings, isRuntimeSettingKey, runtimeSettingDefinitions } from "../../../../lib/runtime-settings";
import { getCurrentUser } from "../../../../lib/session";

function deploymentSettings() {
  return [
    { key: "PORT", value: process.env.PORT ?? "3003", description: "Server listener; change in the hosting service and restart the process." },
    { key: "SQLITE_DATABASE_PATH", value: process.env.SQLITE_DATABASE_PATH ?? "data/matchmakerdirect.sqlite", description: "Database path is selected before the application opens SQLite and cannot be changed safely at runtime." },
    { key: "NODE_ENV", value: process.env.NODE_ENV ?? "development", description: "Framework runtime mode; controlled by the process manager." },
  ];
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (!isAdmin(user)) return NextResponse.json({ error: "관리자 권한이 필요합니다." }, { status: 403 });
  return NextResponse.json({ settings: getAdminRuntimeSettings(), deployment: deploymentSettings() }, { headers: { "Cache-Control": "no-store" } });
}

export function OPTIONS() { return new NextResponse(null, { status: 403 }); }

export async function PUT(request: Request) {
  if (!isTrustedMutationRequest(request)) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (!isAdmin(user)) return NextResponse.json({ error: "관리자 권한이 필요합니다." }, { status: 403 });
  const body = await request.json().catch(() => null) as { values?: unknown; reset?: unknown; clear?: unknown } | null;
  if (!body || !body.values || typeof body.values !== "object" || Array.isArray(body.values) ||
      !Array.isArray(body.reset) || !body.reset.every((key): key is string => typeof key === "string") ||
      !Array.isArray(body.clear) || !body.clear.every((key): key is string => typeof key === "string")) {
    return NextResponse.json({ error: "설정 형식이 올바르지 않습니다." }, { status: 400 });
  }

  const values = body.values as Record<string, unknown>;
  const reset = body.reset as string[];
  const clear = body.clear as string[];
  const definitions = new Map<string, (typeof runtimeSettingDefinitions)[number]>(runtimeSettingDefinitions.map((definition) => [definition.key, definition]));
  if ([...Object.keys(values), ...reset, ...clear].some((key) => !isRuntimeSettingKey(key))) {
    return NextResponse.json({ error: "지원하지 않는 설정 항목입니다." }, { status: 400 });
  }
  if (clear.some(key => ["SUPPORT_ENABLED", "SUPPORT_AI_ENABLED", "SUPPORT_FREE_DAILY_LIMIT", "SUPPORT_AI_DAILY_LIMIT", "OPENROUTER_MODEL"].includes(key))) {
    return NextResponse.json({ error: "고객지원 필수 설정은 비울 수 없습니다. 기본값으로 되돌려 주세요." }, { status: 400 });
  }
  for (const [key, value] of Object.entries(values)) {
    if (typeof value !== "string" || value.length > 4000) return NextResponse.json({ error: "설정 값은 4,000자 이내의 문자열이어야 합니다." }, { status: 400 });
    const definition = definitions.get(key)!;
    if (definition.secret && value.trim() === "") continue;
    if (["ENGAGEMENT_BASELINES_ENABLED", "SUPPORT_ENABLED", "SUPPORT_AI_ENABLED"].includes(key) && value !== "true" && value !== "false") {
      return NextResponse.json({ error: "사용 여부는 true 또는 false로 설정해 주세요." }, { status: 400 });
    }
    if ((key === "SUPPORT_FREE_DAILY_LIMIT" && (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 100)) ||
        (key === "SUPPORT_AI_DAILY_LIMIT" && (!/^\d+$/.test(value) || Number(value) > 500))) {
      return NextResponse.json({ error: "무료 질문 수는 1~100, AI 호출 수는 0~500으로 입력해 주세요." }, { status: 400 });
    }
    if (key === "OPENROUTER_MODEL" && !/^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._:-]*$/i.test(value)) {
      return NextResponse.json({ error: "OpenRouter 모델 ID 형식이 올바르지 않습니다." }, { status: 400 });
    }
    if (key === "NEXT_PUBLIC_SITE_URL" && value.trim()) {
      try {
        const url = new URL(value.trim());
        if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error("invalid_url");
      } catch {
        return NextResponse.json({ error: "사이트 기본 URL에는 올바른 http 또는 https URL을 입력해 주세요." }, { status: 400 });
      }
    }
    if (key === "NEXT_PUBLIC_KAKAO_CHANNEL_URL" && value.trim()) {
      try {
        const url = new URL(value.trim());
        if (url.protocol !== "https:" || url.username || url.password) throw new Error("invalid_url");
      } catch {
        return NextResponse.json({ error: "카카오 채널 URL은 올바른 https URL이어야 합니다." }, { status: 400 });
      }
    }
    if (key === "VERCEL_PROJECT_PRODUCTION_URL" && value.trim() && !/^[a-z0-9.-]+(?::\d+)?$/i.test(value.trim())) {
      return NextResponse.json({ error: "배포 호스트 형식이 올바르지 않습니다." }, { status: 400 });
    }
    if (key === "NEXT_PUBLIC_GOOGLE_ANALYTICS_ID" && value.trim() && !/^G-[A-Z0-9]+$/i.test(value.trim())) {
      return NextResponse.json({ error: "Google Analytics ID 형식이 올바르지 않습니다." }, { status: 400 });
    }
  }
  if (reset.some((key) => clear.includes(key))) return NextResponse.json({ error: "한 설정을 초기화와 비우기로 동시에 지정할 수 없습니다." }, { status: 400 });

  const database = getDatabase();
  const updatedAt = new Date().toISOString();
  const adminUserId = database.prepare("SELECT 1 FROM admin_users WHERE user_id = ?").get(user.id) ? user.id : null;
  const changedKeys = [...new Set([...Object.keys(values), ...reset, ...clear])];
  database.exec("BEGIN IMMEDIATE");
  try {
    for (const key of reset) database.prepare("DELETE FROM runtime_settings WHERE key = ?").run(key);
    for (const key of clear) {
      database.prepare(`
        INSERT INTO runtime_settings (key, value, updated_by, updated_at) VALUES (?, '', ?, ?)
        ON CONFLICT(key) DO UPDATE SET value = '', updated_by = excluded.updated_by, updated_at = excluded.updated_at
      `).run(key, adminUserId, updatedAt);
    }
    for (const [key, rawValue] of Object.entries(values)) {
      const definition = definitions.get(key)!;
      const value = rawValue as string;
      if (reset.includes(key) || clear.includes(key)) continue;
      if (definition.secret && value.trim() === "") continue;
      database.prepare(`
        INSERT INTO runtime_settings (key, value, updated_by, updated_at) VALUES (?, ?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at
      `).run(key, value.trim(), adminUserId, updatedAt);
    }
    recordAdminAction(user.id, "settings_updated", "runtime_settings", "", { keys: changedKeys });
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  revalidatePath("/", "layout");
  revalidatePath("/sitemap.xml");
  revalidatePath("/robots.txt");
  return NextResponse.json({ ok: true, settings: getAdminRuntimeSettings() });
}
