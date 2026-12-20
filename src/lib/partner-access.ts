import "server-only";

import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { getDatabase, type UserRecord } from "./database";
import { isAdmin, isAdManager } from "./admin";
import { isFullAdminMode } from "./admin-view";
import { getCurrentUser } from "./session";

export function isPartner(user: UserRecord | null) {
  return Boolean(user && getDatabase().prepare("SELECT 1 FROM partners WHERE user_id = ?").get(user.id));
}

export function registerPartner(userId: string) {
  getDatabase().prepare("INSERT INTO partners (user_id, code, created_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO NOTHING")
    .run(userId, randomBytes(12).toString("base64url"), new Date().toISOString());
}

export async function requirePartner() {
  const user = await getCurrentUser();
  if (!user) redirect("/signup?next=/admin");
  if (isAdmin(user)) {
    if (await isFullAdminMode(user.id)) redirect("/admin");
    return user;
  }
  if (isAdManager(user)) redirect("/admin/ads");
  if (!isPartner(user)) redirect("/admin");
  return user;
}
