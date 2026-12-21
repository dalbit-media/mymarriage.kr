import "server-only";

import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { ensurePartnerPromo, getDatabase, type UserRecord } from "./database";
import { isAdmin, isAdManager } from "./admin";
import { isFullAdminMode } from "./admin-view";
import { getCurrentUser } from "./session";

export function isPartner(user: UserRecord | null) {
  return Boolean(user && getDatabase().prepare("SELECT 1 FROM partners WHERE user_id = ?").get(user.id));
}

export function registerPartner(userId: string) {
  const database = getDatabase();
  database.exec("BEGIN IMMEDIATE");
  try {
    database.prepare("INSERT INTO partners (user_id, code, created_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO NOTHING")
      .run(userId, randomBytes(12).toString("base64url"), new Date().toISOString());
    ensurePartnerPromo(database, userId);
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

export async function requirePartner() {
  const user = await getCurrentUser();
  if (!user) redirect("/signup?next=/admin");
  if (isAdmin(user)) {
    if (await isFullAdminMode(user.id)) redirect("/admin");
    return user;
  }
  if (!isPartner(user)) redirect(isAdManager(user) ? "/admin/ads" : "/admin");
  return user;
}
