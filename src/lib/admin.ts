import "server-only";

import { redirect } from "next/navigation";
import { getCurrentUser, } from "./session";
import type { UserRecord } from "./database";

function adminIdentifiers(){return new Set((process.env.ADMIN_IDENTIFIERS??"").split(",").map(value=>value.trim().toLowerCase()).filter(Boolean));}

export function isAdmin(user:UserRecord|null){
  if(!user)return false;
  const allowed=adminIdentifiers();
  return Boolean((user.email&&allowed.has(user.email.toLowerCase()))||(user.phone&&allowed.has(user.phone.toLowerCase())));
}

export async function requireAdmin(){
  const user=await getCurrentUser();
  if(!user)redirect("/signup?next=/admin");
  if(!isAdmin(user))redirect("/");
  return user;
}
