import "server-only";

import { redirect } from "next/navigation";
import { isAdmin, isAdManager } from "./admin";
import { isFullAdminMode } from "./admin-view";
import { getCurrentUser } from "./session";
import { getDatabase } from "./database";

export function registerAdManager(userId: string) {
  getDatabase().prepare("INSERT INTO ad_managers (user_id, created_at) VALUES (?, ?) ON CONFLICT(user_id) DO NOTHING")
    .run(userId, new Date().toISOString());
}

export async function requireAdManager() {
  const user = await getCurrentUser();
  if (!user) redirect("/signup?next=/admin/ads");
  if (isAdmin(user)) {
    if (!(await isFullAdminMode(user.id)) && !isAdManager(user)) redirect("/admin");
    return user;
  }
  if (!isAdManager(user)) redirect("/online-fair");
  return user;
}
