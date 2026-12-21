import { getDatabase } from "../../../lib/database";
import { requireFullAdmin } from "../../../lib/admin";
import { isMembershipPlan, membershipPlans } from "../../../lib/payment-plans";
import styles from "../admin.module.css";

export default async function AdminPaymentsPage() {
  await requireFullAdmin();
  const payments=getDatabase().prepare(`
    SELECT payments.order_id,payments.plan_id,payments.amount,payments.status,payments.created_at,payments.paid_at,
      COALESCE(users.email,users.phone,'연락처 없음') AS account,partners.code AS partner_code,
      partner_commissions.amount AS commission,payment_promotions.code AS promo_code,payment_promotions.discount_amount
    FROM payments JOIN users ON users.id=payments.user_id
    LEFT JOIN partners ON partners.user_id=payments.partner_user_id
    LEFT JOIN partner_commissions ON partner_commissions.payment_id=payments.id
    LEFT JOIN payment_promotions ON payment_promotions.payment_id=payments.id
    ORDER BY payments.created_at DESC LIMIT 500
  `).all() as {order_id:string;plan_id:string;amount:number;status:string;created_at:string;paid_at:string|null;account:string;partner_code:string|null;commission:number|null;promo_code:string|null;discount_amount:number|null}[];
  const paid=payments.filter(payment=>payment.status==="paid");
  const total=paid.reduce((sum,payment)=>sum+payment.amount,0);
  return <main className={styles.main}>
    <header className={styles.heading}><div><p className={styles.eyebrow}>TOSS PAYMENTS</p><h1>결제 내역</h1></div><p>최근 결제 {payments.length}건 · 완료 결제액 {total.toLocaleString("ko-KR")}원</p></header>
    {payments.length?<div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>주문 번호</th><th>회원</th><th>상품</th><th>금액</th><th>프로모션</th><th>상태</th><th>귀속 파트너</th><th>수수료</th><th>결제일</th></tr></thead><tbody>{payments.map(payment=><tr key={payment.order_id}><td>{payment.order_id}</td><td>{payment.account}</td><td>{isMembershipPlan(payment.plan_id)?membershipPlans[payment.plan_id].label:payment.plan_id} 멤버십</td><td>{payment.amount.toLocaleString()}원</td><td>{payment.promo_code?`${payment.promo_code} (−${payment.discount_amount?.toLocaleString()}원)`:"—"}</td><td>{payment.status}</td><td>{payment.partner_code??"없음"}</td><td>{payment.commission?.toLocaleString()??"—"}원</td><td>{payment.paid_at?new Date(payment.paid_at).toLocaleString("ko-KR"):new Date(payment.created_at).toLocaleString("ko-KR")}</td></tr>)}</tbody></table></div>:<div className={styles.empty}>결제 내역이 없습니다.</div>}
  </main>;
}
