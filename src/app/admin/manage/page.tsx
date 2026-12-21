import Link from "next/link";
import { requireFullAdmin } from "../../../lib/admin";
import styles from "../admin.module.css";

const groups = [
  { title: "결제와 정산", links: [["/admin/payments", "결제 내역"], ["/admin/commissions", "파트너 수수료"], ["/admin/promotions", "프로모션 코드"]] },
  { title: "사이트 운영", links: [["/admin/settings", "사이트 설정"], ["/admin/support", "고객지원 답변"], ["/admin/users", "사용자"], ["/admin/reports", "신고 관리"], ["/admin/audit", "관리자 이력"]] },
  { title: "분석과 안전", links: [["/admin/growth", "성장"], ["/admin/activity", "활동"], ["/admin/telemetry", "텔레메트리"], ["/admin/risk", "위험"]] },
];

export default async function AdminManagePage() {
  await requireFullAdmin();
  return <main className={styles.main}>
    <header className={styles.heading}><div><p className={styles.eyebrow}>ADMINISTRATION</p><h1>운영·설정</h1></div><p>결제, 프로모션, 사이트 설정과 운영 현황을 한곳에서 관리합니다.</p></header>
    <div className={styles.managementGroups}>{groups.map(group=><section className={styles.settingsGroup} key={group.title}>
      <h2>{group.title}</h2><ul>{group.links.map(([href,label])=><li key={href}><Link href={href}>{label} →</Link></li>)}</ul>
    </section>)}</div>
  </main>;
}
