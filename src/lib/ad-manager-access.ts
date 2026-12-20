import "server-only";

import { redirect } from "next/navigation";
import { isAdmin, isAdManager } from "./admin";
import { isFullAdminMode } from "./admin-view";
import { getCurrentUser } from "./session";

export async function requireAdManager() {
  const user = await getCurrentUser();
  if (!user) redirect("/signup?next=/admin/ads");
  if (isAdmin(user)) {
    if (!(await isFullAdminMode(user.id))) redirect("/admin");
    return user;
  }
  if (!isAdManager(user)) redirect("/online-fair");
  return user;
}
