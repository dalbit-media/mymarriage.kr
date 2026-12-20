import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isAdmin, isAdManager } from "../../lib/admin";
import { isFullAdminMode } from "../../lib/admin-view";
import { isPartner } from "../../lib/partner-access";
import { getCurrentUser } from "../../lib/session";
import styles from "./admin.module.css";
import AdminHeader from "./admin-header";

export async function generateMetadata():Promise<Metadata>{
  const user=await getCurrentUser();
  const admin=user?isAdmin(user):false;
  const adManagerOnly=Boolean(user&&!admin&&isAdManager(user));
  const fullAdminView=Boolean(user&&admin&&await isFullAdminMode(user.id));
  return {title:adManagerOnly?"Ad Management":fullAdminView?"운영 관리자":"파트너 센터",robots:{index:false,follow:false,noarchive:true}};
}

export default async function AdminLayout({children}:{children:React.ReactNode}){
  const user=await getCurrentUser();
  if(!user)redirect("/signup?next=/admin");
  const admin=isAdmin(user);
  const adManagerOnly=!admin&&isAdManager(user);
  const partnerOnly=!admin&&!adManagerOnly&&isPartner(user);
  if(!admin&&!partnerOnly&&!adManagerOnly)redirect("/");
  const partnerCenterView=partnerOnly||(admin&&!(await isFullAdminMode(user.id)));
  return <div className={styles.shell}><AdminHeader admin={admin} adManagerOnly={adManagerOnly} partnerCenterView={partnerCenterView}/>{children}</div>;
}
