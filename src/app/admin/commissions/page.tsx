import { getDatabase } from "../../../lib/database";
import { requireFullAdmin } from "../../../lib/admin";
import { isMembershipPlan, membershipPlans } from "../../../lib/payment-plans";
import styles from "../admin.module.css";
import PayoutAction from "./payout-action";

export default async function AdminCommissionsPage({searchParams}:PageProps<"/admin/commissions">) {
  await requireFullAdmin();
  const params=await searchParams;
  const partnerFilter=typeof params.partner==="string"?params.partner:"";
  const database=getDatabase();
  const pendingPartners=database.prepare(`
    SELECT partners.user_id,partners.code,COALESCE(users.email,users.phone,'연락처 없음') AS account,
      COUNT(partner_commissions.payment_id) AS commission_count,
      COALESCE(SUM(partner_commissions.amount),0) AS pending_amount
    FROM partners JOIN users ON users.id=partners.user_id
    JOIN partner_commissions ON partner_commissions.partner_user_id=partners.user_id
    WHERE partner_commissions.status='pending' AND partner_commissions.reversed_at IS NULL
      AND (?='' OR partners.user_id=?)
    GROUP BY partners.user_id ORDER BY pending_amount DESC
  `).all(partnerFilter,partnerFilter) as {user_id:string;code:string;account:string;commission_count:number;pending_amount:number}[];
  const commissions=database.prepare(`
    SELECT partner_commissions.payment_id,partner_commissions.partner_user_id,partner_commissions.amount,
      partner_commissions.status,partner_commissions.created_at,partner_commissions.paid_at,
      partner_commissions.payout_id,partners.code AS partner_code,
      COALESCE(partner_users.email,partner_users.phone,'연락처 없음') AS partner_account,
      COALESCE(referred_users.email,referred_users.phone,'연락처 없음') AS referred_account,
      payments.plan_id,payments.order_id
    FROM partner_commissions
    JOIN partners ON partners.user_id=partner_commissions.partner_user_id
    JOIN users AS partner_users ON partner_users.id=partners.user_id
    JOIN payments ON payments.id=partner_commissions.payment_id
    JOIN users AS referred_users ON referred_users.id=payments.user_id
    ORDER BY partner_commissions.created_at DESC LIMIT 500
  `).all() as {payment_id:string;partner_user_id:string;amount:number;status:string;created_at:string;paid_at:string|null;payout_id:string|null;partner_code:string;partner_account:string;referred_account:string;plan_id:string;order_id:string}[];
  const payouts=database.prepare(`
    SELECT commission_payouts.id,commission_payouts.amount,commission_payouts.reference,commission_payouts.created_at,
      partners.code AS partner_code,COALESCE(users.email,users.phone,'연락처 없음') AS partner_account
    FROM commission_payouts JOIN partners ON partners.user_id=commission_payouts.partner_user_id
    JOIN users ON users.id=partners.user_id ORDER BY commission_payouts.created_at DESC LIMIT 100
  `).all() as {id:string;amount:number;reference:string;created_at:string;partner_code:string;partner_account:string}[];
  const pendingTotal=pendingPartners.reduce((sum,partner)=>sum+partner.pending_amount,0);
  return <main className={styles.main}>
    <header className={styles.heading}><div><p className={styles.eyebrow}>파트너 수수료</p><h1>수수료 정산</h1></div><p>정산 대기 {pendingTotal.toLocaleString("ko-KR")}원 · 소개 고객의 결제가 승인되면 결제액의 10%가 자동 적립됩니다. 계좌 이체 후 지급 완료로 기록하세요. 이 화면은 실제 송금을 실행하지 않습니다.</p></header>
    <section className={styles.subsection}><h2>파트너별 정산 대기</h2>{pendingPartners.length?<div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>파트너</th><th>파트너 코드</th><th>수수료 건수</th><th>정산 금액</th><th>송금 메모</th><th>처리</th></tr></thead><tbody>{pendingPartners.map(partner=><tr key={partner.user_id}><td>{partner.account}</td><td>{partner.code}</td><td>{partner.commission_count}</td><td>{partner.pending_amount.toLocaleString()}원</td><td colSpan={2}><PayoutAction partnerUserId={partner.user_id} amount={partner.pending_amount}/></td></tr>)}</tbody></table></div>:<div className={styles.empty}>정산 대기 중인 수수료가 없습니다.</div>}</section>
    <section className={styles.subsection}><h2>수수료 내역</h2>{commissions.length?<div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>적립일</th><th>파트너</th><th>소개 고객</th><th>멤버십</th><th>결제 금액 기준 수수료</th><th>상태</th><th>정산</th></tr></thead><tbody>{commissions.map(item=><tr key={item.payment_id}><td>{new Date(item.created_at).toLocaleString("ko-KR")}</td><td>{item.partner_account} · {item.partner_code}</td><td>{item.referred_account}</td><td>{isMembershipPlan(item.plan_id)?membershipPlans[item.plan_id].label:item.plan_id}</td><td>{item.amount.toLocaleString()}원</td><td>{item.status}</td><td>{item.payout_id??"—"}</td></tr>)}</tbody></table></div>:<div className={styles.empty}>수수료 내역이 없습니다.</div>}</section>
    <section className={styles.subsection}><h2>지급 이력</h2>{payouts.length?<div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>지급일</th><th>파트너</th><th>금액</th><th>송금 메모 / 거래 ID</th><th>정산 ID</th></tr></thead><tbody>{payouts.map(payout=><tr key={payout.id}><td>{new Date(payout.created_at).toLocaleString("ko-KR")}</td><td>{payout.partner_account} · {payout.partner_code}</td><td>{payout.amount.toLocaleString()}원</td><td>{payout.reference||"—"}</td><td>{payout.id}</td></tr>)}</tbody></table></div>:<div className={styles.empty}>아직 지급 처리된 내역이 없습니다.</div>}</section>
  </main>;
}
