import "server-only";

import { cookies } from "next/headers";

export const adminModeCookieName = "na-ui-gyeol-admin-mode";

export async function isFullAdminMode(userId: string) {
  return (await cookies()).get(adminModeCookieName)?.value === userId;
}
