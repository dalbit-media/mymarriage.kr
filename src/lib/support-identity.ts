import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { getMembershipStatus } from "./membership";
import { getCurrentUser } from "./session";

const cookieName = "na-ui-gyeol-support";

export async function getSupportIdentity() {
  const user = await getCurrentUser();
  const existing = (await cookies()).get(cookieName)?.value;
  const token = existing && /^[A-Za-z0-9_-]{43}$/.test(existing) ? existing : randomBytes(32).toString("base64url");
  const subject = user ? `user:${user.id}` : `visitor:${createHash("sha256").update(token).digest("hex")}`;
  return { subject, token, newToken: token !== existing, paid: user ? getMembershipStatus(user.id).active : false };
}

export function setSupportCookie(response:NextResponse, identity:Awaited<ReturnType<typeof getSupportIdentity>>) {
  if (identity.newToken) response.cookies.set(cookieName,identity.token,{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",path:"/",maxAge:365*24*60*60});
}

export function supportConversationOwner(identity:Awaited<ReturnType<typeof getSupportIdentity>>) {
  return createHash("sha256").update(identity.token).digest("hex");
}
