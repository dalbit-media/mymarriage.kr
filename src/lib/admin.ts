import "server-only";

import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import { getDatabase } from "./database";
import { getCurrentUser } from "./session";
import type { UserRecord } from "./database";
import { getRuntimeSetting } from "./runtime-settings";
import { isFullAdminMode } from "./admin-view";

function adminIdentifiers(){return new Set(getRuntimeSetting("ADMIN_IDENTIFIERS").split(",").map(value=>value.trim().toLowerCase()).filter(Boolean));}

export function isAdmin(user:UserRecord|null){
  if(!user)return false;
  if(getDatabase().prepare("SELECT 1 FROM admin_users WHERE user_id = ?").get(user.id))return true;
  const allowed=adminIdentifiers();
  return Boolean((user.email&&allowed.has(user.email.toLowerCase()))||(user.phone&&allowed.has(user.phone.toLowerCase())));
}

export function isAdManager(user:UserRecord|null){
  if(!user)return false;
  if(getDatabase().prepare("SELECT 1 FROM ad_managers WHERE user_id = ?").get(user.id))return true;
  const allowed=new Set(getRuntimeSetting("AD_MANAGER_IDENTIFIERS").split(",").map(value=>value.trim().toLowerCase()).filter(Boolean));
  return Boolean((user.email&&allowed.has(user.email.toLowerCase()))||(user.phone&&allowed.has(user.phone.toLowerCase())));
}

export async function requireAdmin(){
  const user=await getCurrentUser();
  if(!user)redirect("/signup?next=/admin");
  if(!isAdmin(user)){
    if(isAdManager(user))redirect("/admin/ads");
    const partner=getDatabase().prepare("SELECT 1 FROM partners WHERE user_id = ?").get(user.id);
    redirect(partner?"/admin":"/");
  }
  return user;
}

export async function requireFullAdmin(){
  const user=await requireAdmin();
  if(!(await isFullAdminMode(user.id)))redirect("/admin");
  return user;
}

export function recordAdminAction(adminUserId:string,action:string,entityType:string,entityId="",details:Record<string,unknown>={}){
  const database=getDatabase();
  const administrator=database.prepare("SELECT 1 FROM admin_users WHERE user_id = ?").get(adminUserId);
  database.prepare("INSERT INTO admin_audit_log (id,admin_user_id,action,entity_type,entity_id,details,created_at) VALUES (?,?,?,?,?,?,?)")
    .run(randomUUID(),administrator?adminUserId:null,action,entityType,entityId,JSON.stringify(details),new Date().toISOString());
}
