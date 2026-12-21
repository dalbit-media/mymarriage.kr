import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { exchangeOAuthCode, getOAuthIdentity, isSocialProvider, oauthCookieName, readOAuthContext, upsertOAuthUser } from "../../../../../../lib/oauth";
import { createSession } from "../../../../../../lib/session";
import { referralCookieName } from "../../../../../../lib/referrals";
import { registerPartner } from "../../../../../../lib/partner-access";

async function completeOAuth(request: Request, providerValue: string, values: URLSearchParams) {
  const origin = new URL(request.url).origin;
  const cookieStore = await cookies();
  const context = readOAuthContext(cookieStore.get(oauthCookieName)?.value);
  const signupUrl = new URL("/signup", origin);
  if (context?.partnerSignup) signupUrl.searchParams.set("next", "/partner");
  if (context?.advertiserSignup) signupUrl.searchParams.set("next", "/online-fair/manage");
  cookieStore.delete(oauthCookieName);
  const code = values.get("code");
  const state = values.get("state");
  if (!isSocialProvider(providerValue) || !context || context.provider !== providerValue || !code || !state || state !== context.state) { signupUrl.searchParams.set("error", "oauth_invalid"); return NextResponse.redirect(signupUrl); }
  try {
    const redirectUri = `${origin}/api/auth/oauth/${providerValue}/callback`;
    const tokens = await exchangeOAuthCode(providerValue, code, state, context.verifier, redirectUri);
    const identity = await getOAuthIdentity(providerValue, tokens);
    const userId = upsertOAuthUser(providerValue, identity.accountId, identity.email, cookieStore.get(referralCookieName)?.value);
    await createSession(userId);
    if (context.partnerSignup) registerPartner(userId);
    cookieStore.delete(referralCookieName);
    return NextResponse.redirect(`${origin}${context.partnerSignup ? "/admin" : context.advertiserSignup ? "/online-fair/manage" : "/profile"}`);
  } catch (error) {
    console.error("Could not complete OAuth sign-in", error);
    signupUrl.searchParams.set("error", "oauth_failed");
    return NextResponse.redirect(signupUrl);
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
