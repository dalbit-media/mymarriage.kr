import "server-only";

import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { getDatabase } from "./database";
import { recordReferral } from "./referrals";
import { getRuntimeSetting } from "./runtime-settings";

export const socialProviders = ["kakao", "naver", "google", "apple"] as const;
export type SocialProvider = (typeof socialProviders)[number];
export const oauthCookieName = "na-ui-gyeol-oauth";

type ProviderSettings = { clientId: string; clientSecret: string; authorizationUrl: string; tokenUrl: string; scope: string };
const providerEnvironment: Record<SocialProvider, { id: Parameters<typeof getRuntimeSetting>[0]; secret: Parameters<typeof getRuntimeSetting>[0] }> = {
  kakao: { id: "KAKAO_CLIENT_ID", secret: "KAKAO_CLIENT_SECRET" },
  naver: { id: "NAVER_CLIENT_ID", secret: "NAVER_CLIENT_SECRET" },
  google: { id: "GOOGLE_CLIENT_ID", secret: "GOOGLE_CLIENT_SECRET" },
  apple: { id: "APPLE_CLIENT_ID", secret: "APPLE_CLIENT_SECRET" },
};

export function isSocialProvider(value: string): value is SocialProvider {
  return socialProviders.includes(value as SocialProvider);
}

export function getProviderAvailability() {
  return Object.fromEntries(socialProviders.map((provider) => {
    const environment = providerEnvironment[provider];
    return [provider, Boolean(getRuntimeSetting(environment.id) && getRuntimeSetting(environment.secret))];
  })) as Record<SocialProvider, boolean>;
}

export function getProviderSettings(provider: SocialProvider): ProviderSettings | null {
  const environment = providerEnvironment[provider];
  const clientId = getRuntimeSetting(environment.id);
  const clientSecret = getRuntimeSetting(environment.secret);
  if (!clientId || !clientSecret) return null;
  if (provider === "google") return { clientId, clientSecret, authorizationUrl: "https://accounts.google.com/o/oauth2/v2/auth", tokenUrl: "https://oauth2.googleapis.com/token", scope: "openid email profile" };
  if (provider === "kakao") return { clientId, clientSecret, authorizationUrl: "https://kauth.kakao.com/oauth/authorize", tokenUrl: "https://kauth.kakao.com/oauth/token", scope: "profile_nickname account_email" };
  if (provider === "naver") return { clientId, clientSecret, authorizationUrl: "https://nid.naver.com/oauth2.0/authorize", tokenUrl: "https://nid.naver.com/oauth2.0/token", scope: "" };
  return { clientId, clientSecret, authorizationUrl: "https://appleid.apple.com/auth/authorize", tokenUrl: "https://appleid.apple.com/auth/token", scope: "name email" };
}

export function createOAuthContext(provider: SocialProvider, partnerSignup = false, advertiserSignup = false, signupQuery = "") {
  const state = randomBytes(24).toString("base64url");
  const verifier = randomBytes(48).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const value = Buffer.from(JSON.stringify({ provider, state, verifier, partnerSignup, advertiserSignup, signupQuery })).toString("base64url");
  return { state, verifier, challenge, value };
}

export function readOAuthContext(value: string | undefined) {
  if (!value) return null;
  try {
    const parsed = JSON.parse(Buffer.from(value, "base64url").toString()) as { provider?: unknown; state?: unknown; verifier?: unknown; partnerSignup?: unknown; advertiserSignup?: unknown; signupQuery?: unknown };
    if (typeof parsed.provider !== "string" || !isSocialProvider(parsed.provider) || typeof parsed.state !== "string" || typeof parsed.verifier !== "string" || parsed.partnerSignup !== undefined && typeof parsed.partnerSignup !== "boolean" || parsed.advertiserSignup !== undefined && typeof parsed.advertiserSignup !== "boolean" || parsed.signupQuery !== undefined && (typeof parsed.signupQuery !== "string" || parsed.signupQuery.length > 4000)) return null;
    return { provider: parsed.provider, state: parsed.state, verifier: parsed.verifier, partnerSignup: parsed.partnerSignup === true, advertiserSignup: parsed.advertiserSignup === true, signupQuery: typeof parsed.signupQuery === "string" ? parsed.signupQuery : "" };
  } catch { return null; }
}

export async function exchangeOAuthCode(provider: SocialProvider, code: string, state: string, verifier: string, redirectUri: string) {
  const settings = getProviderSettings(provider);
  if (!settings) throw new Error("provider_unavailable");
  const body = new URLSearchParams({ grant_type: "authorization_code", code, client_id: settings.clientId, client_secret: settings.clientSecret, redirect_uri: redirectUri });
  if (provider === "google") body.set("code_verifier", verifier);
  if (provider === "naver") body.set("state", state);
  const response = await fetch(settings.tokenUrl, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body, cache: "no-store" });
  const result = await response.json() as { access_token?: string; id_token?: string; error?: string };
  if (!response.ok || result.error || !result.access_token && !result.id_token) throw new Error("token_exchange_failed");
  return result;
}

export async function getOAuthIdentity(provider: SocialProvider, tokens: { access_token?: string; id_token?: string }) {
  if (provider === "apple") {
    if (!tokens.id_token) throw new Error("identity_missing");
    const settings = getProviderSettings(provider)!;
    const { payload } = await jwtVerify(tokens.id_token, createRemoteJWKSet(new URL("https://appleid.apple.com/auth/keys")), { issuer: "https://appleid.apple.com", audience: settings.clientId });
    if (!payload.sub) throw new Error("identity_missing");
    return { accountId: payload.sub, email: typeof payload.email === "string" ? payload.email.toLowerCase() : null };
  }
  if (!tokens.access_token) throw new Error("identity_missing");
  const headers = { authorization: `Bearer ${tokens.access_token}` };
  if (provider === "google") {
    const profile = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers, cache: "no-store" }).then((response) => response.json()) as { sub?: string; email?: string };
    if (!profile.sub) throw new Error("identity_missing");
    return { accountId: profile.sub, email: profile.email?.toLowerCase() ?? null };
  }
  if (provider === "kakao") {
    const profile = await fetch("https://kapi.kakao.com/v2/user/me", { headers, cache: "no-store" }).then((response) => response.json()) as { id?: string | number; kakao_account?: { email?: string } };
    if (!profile.id) throw new Error("identity_missing");
    return { accountId: String(profile.id), email: profile.kakao_account?.email?.toLowerCase() ?? null };
  }
  const profile = await fetch("https://openapi.naver.com/v1/nid/me", { headers, cache: "no-store" }).then((response) => response.json()) as { response?: { id?: string; email?: string } };
  if (!profile.response?.id) throw new Error("identity_missing");
  return { accountId: profile.response.id, email: profile.response.email?.toLowerCase() ?? null };
}

export function upsertOAuthUser(provider: SocialProvider, accountId: string, email: string | null, referralToken?: string) {
  const database = getDatabase();
  const account = database.prepare("SELECT user_id FROM oauth_accounts WHERE provider = ? AND provider_account_id = ?").get(provider, accountId) as { user_id: string } | undefined;
  if (account) return account.user_id;
  const existing = email ? database.prepare("SELECT id FROM users WHERE email = ?").get(email) as { id: string } | undefined : undefined;
  const userId = existing?.id ?? randomUUID();
  const now = new Date().toISOString();
  database.exec("BEGIN");
  try {
    if (!existing) {
      database.prepare("INSERT INTO users (id, email, auth_provider, created_at) VALUES (?, ?, ?, ?)").run(userId, email, provider, now);
      recordReferral(userId, referralToken);
    }
    database.prepare("INSERT INTO oauth_accounts (provider, provider_account_id, user_id, created_at) VALUES (?, ?, ?, ?)").run(provider, accountId, userId, now);
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  return userId;
}
