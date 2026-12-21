import Link from "next/link";
import { getDatabase } from "../../../lib/database";
import { requireFullAdmin } from "../../../lib/admin";
import styles from "../admin.module.css";
import CommissionAction from "./commission-action";

export default async function AdminPartnersPage() {
  await requireFullAdmin();
  const partners=getDatabase().prepare(`
    SELECT partners.user_id,partners.code,partners.created_at,partners.commission_percent + partners.commission_fraction_quarters / 4.0 AS commission_percent,users.email,users.phone,
      (SELECT COUNT(*) FROM referrals WHERE referrals.partner_user_id=partners.user_id) AS referrals,
      (SELECT COUNT(DISTINCT payments.user_id) FROM payments WHERE payments.partner_user_id=partners.user_id AND payments.status='paid') AS paying_users,
      (SELECT COALESCE(SUM(amount),0) FROM payments WHERE payments.partner_user_id=partners.user_id AND status='paid') AS paid_amount,
      (SELECT COALESCE(SUM(amount),0) FROM partner_commissions WHERE partner_user_id=partners.user_id AND status='pending' AND reversed_at IS NULL) AS pending_commission,
      (SELECT COALESCE(SUM(amount),0) FROM partner_commissions WHERE partner_user_id=partners.user_id AND status='paid' AND reversed_at IS NULL) AS paid_commission
    FROM partners JOIN users ON users.id=partners.user_id ORDER BY partners.created_at DESC
  `).all() as {user_id:string;code:string;created_at:string;commission_percent:number;email:string|null;phone:string|null;referrals:number;paying_users:number;paid_amount:number;pending_commission:number;paid_commission:number}[];
  return <main className={styles.main}>
    <header className={styles.heading}><div><p className={styles.eyebrow}>파트너 프로그램</p><h1>파트너 관리</h1></div><p>{partners.length.toLocaleString("ko-KR")}명의 파트너 · 소개 고객과 결제 및 정산 현황</p></header>
    <p className={styles.deploymentNote}>기본 커미션은 최소 10%이며 비율은 0.25%p 단위로 설정할 수 있습니다. 변경된 비율은 이후 승인된 결제에 적용되며, 기존 적립 내역은 변경되지 않습니다.</p>
    {partners.length?<div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>파트너</th><th>파트너 코드</th><th>커미션 비율</th><th>소개 고객</th><th>결제 회원</th><th>결제 금액</th><th>정산 대기</th><th>지급 완료</th><th>등록일</th></tr></thead><tbody>{partners.map(partner=><tr key={partner.user_id}><td>{partner.email??partner.phone??partner.user_id}</td><td>{partner.code}</td><td><CommissionAction partnerUserId={partner.user_id} commissionPercent={partner.commission_percent}/></td><td>{partner.referrals.toLocaleString()}명</td><td>{partner.paying_users.toLocaleString()}명</td><td>{partner.paid_amount.toLocaleString()}원</td><td><Link href={`/admin/commissions?partner=${partner.user_id}`}>{partner.pending_commission.toLocaleString()}원</Link></td><td>{partner.paid_commission.toLocaleString()}원</td><td>{new Date(partner.created_at).toLocaleDateString("ko-KR")}</td></tr>)}</tbody></table></div>:<div className={styles.empty}>등록된 파트너가 없습니다.</div>}
  </main>;
}
