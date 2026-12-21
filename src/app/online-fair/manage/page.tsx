import { redirect } from "next/navigation";
import Link from "next/link";
import { isAdManager } from "../../../lib/admin";
import { getCurrentUser } from "../../../lib/session";
import JoinAdvertiser from "./join-advertiser";
import styles from "../../partner/partner.module.css";

export default async function FairManagePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/signup?next=%2Fonline-fair%2Fmanage");
  if (isAdManager(user)) redirect("/admin/ads");
  return <main className={styles.page}><section className={styles.section}>
    <div className={styles.sectionHeading}><p>ONLINE FAIR ADS</p><h1>온라인 박람회 광고 시작하기</h1><p>광고 관리 권한을 등록하고 광고 관리 화면으로 이동합니다. 현재 광고와 잔액은 이 브라우저에만 저장되는 데모입니다.</p></div>
    <div className={styles.actions}><JoinAdvertiser/><Link href="/online-fair">박람회로 돌아가기</Link></div>
  </section></main>;
}
