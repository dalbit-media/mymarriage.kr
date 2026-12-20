import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { exchangeOAuthCode, getOAuthIdentity, isSocialProvider, oauthCookieName, readOAuthContext, upsertOAuthUser } from "../../../../../../lib/oauth";
import { createSession } from "../../../../../../lib/session";
import { referralCookieName } from "../../../../../../lib/referrals";

async function completeOAuth(request: Request, providerValue: string, values: URLSearchParams) {
  const origin = new URL(request.url).origin;
  const cookieStore = await cookies();
  const context = readOAuthContext(cookieStore.get(oauthCookieName)?.value);
  cookieStore.delete(oauthCookieName);
  const code = values.get("code");
  const state = values.get("state");
  if (!isSocialProvider(providerValue) || !context || context.provider !== providerValue || !code || !state || state !== context.state) return NextResponse.redirect(`${origin}/signup?error=oauth_invalid`);
  try {
    const redirectUri = `${origin}/api/auth/oauth/${providerValue}/callback`;
    const tokens = await exchangeOAuthCode(providerValue, code, state, context.verifier, redirectUri);
    const identity = await getOAuthIdentity(providerValue, tokens);
    await createSession(upsertOAuthUser(providerValue, identity.accountId, identity.email, cookieStore.get(referralCookieName)?.value));
    cookieStore.delete(referralCookieName);
    return NextResponse.redirect(`${origin}/profile`);
  } catch {
    return NextResponse.redirect(`${origin}/signup?error=oauth_failed`);
  }
}

export async function GET(request: Request, { params }: { params: Promise<{ provider: string }> }) {
  return completeOAuth(request, (await params).provider, new URL(request.url).searchParams);
}

export async function POST(request: Request, { params }: { params: Promise<{ provider: string }> }) {
  const values = new URLSearchParams();
  for (const [key, value] of (await request.formData()).entries()) if (typeof value === "string") values.set(key, value);
  return completeOAuth(request, (await params).provider, values);
}
