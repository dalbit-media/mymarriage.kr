import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createOAuthContext, getProviderSettings, isSocialProvider, oauthCookieName } from "../../../../../lib/oauth";

export async function GET(request: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const origin = new URL(request.url).origin;
  if (!isSocialProvider(provider)) return NextResponse.redirect(`${origin}/signup?error=provider_unknown`);
  const settings = getProviderSettings(provider);
  if (!settings) return NextResponse.redirect(`${origin}/signup?error=provider_unavailable&provider=${provider}`);
  const context = createOAuthContext(provider);
  const redirectUri = `${origin}/api/auth/oauth/${provider}/callback`;
  const authorization = new URL(settings.authorizationUrl);
  authorization.searchParams.set("client_id", settings.clientId);
  authorization.searchParams.set("redirect_uri", redirectUri);
  authorization.searchParams.set("response_type", "code");
  authorization.searchParams.set("state", context.state);
  if (settings.scope) authorization.searchParams.set("scope", settings.scope);
  if (provider === "google") {
    authorization.searchParams.set("code_challenge", context.challenge);
    authorization.searchParams.set("code_challenge_method", "S256");
  }
  if (provider === "apple") authorization.searchParams.set("response_mode", "form_post");
  (await cookies()).set(oauthCookieName, context.value, { httpOnly: true, sameSite: provider === "apple" && process.env.NODE_ENV === "production" ? "none" : "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 600 });
  return NextResponse.redirect(authorization);
}
