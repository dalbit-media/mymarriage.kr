"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUser } from "../../lib/session";
import { isAdmin } from "../../lib/admin";
import { adminModeCookieName } from "../../lib/admin-view";

export async function setAdminMode(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/signup?next=/admin");
  if (!isAdmin(user)) redirect("/admin");

  const mode = formData.get("mode");
  if (mode !== "partner" && mode !== "full") {
    throw new Error("Invalid admin mode.");
  }

  const cookieStore = await cookies();
  if (mode === "full") {
    cookieStore.set(adminModeCookieName, user.id, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  } else {
    cookieStore.delete(adminModeCookieName);
  }

  redirect("/admin");
}
