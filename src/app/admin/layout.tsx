import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "../../lib/admin";
import styles from "./admin.module.css";

export const metadata:Metadata={title:"운영 관리자",robots:{index:false,follow:false,noarchive:true}};

const navigation=[['/admin','개요'],['/admin/users','사용자'],['/admin/growth','성장'],['/admin/activity','활동'],['/admin/telemetry','텔레메트리'],['/admin/risk','위험']];

export default async function AdminLayout({children}:{children:React.ReactNode}){
  await requireAdmin();
  return <div className={styles.shell}><header className={styles.header}><Link href="/admin">나의결혼 운영</Link><nav aria-label="관리자 메뉴">{navigation.map(([href,label])=><Link href={href} key={href}>{label}</Link>)}</nav></header>{children}</div>;
}
