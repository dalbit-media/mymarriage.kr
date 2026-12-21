import Link from "next/link";
import { getDatabase } from "../../../lib/database";
import { requirePartner } from "../../../lib/partner-access";
import { isMembershipPlan, membershipPlans } from "../../../lib/payment-plans";
import styles from "../admin.module.css";

type CommissionRow = {
  amount: number;
  status: string;
  created_at: string;
  paid_at: string | null;
  plan_id: string;
  payout_reference: string | null;
};

type PayoutRow = {
  amount: number;
  reference: string;
  created_at: string;
};

export default async function PartnerPayoutsPage() {
  const user = await requirePartner();
  const database = getDatabase();
  const totals = database.prepare(`
    SELECT
      COALESCE(SUM(CASE WHEN status = 'pending' AND reversed_at IS NULL THEN amount ELSE 0 END), 0) AS pending,
      COALESCE(SUM(CASE WHEN status = 'paid' AND reversed_at IS NULL THEN amount ELSE 0 END), 0) AS paid,
      COUNT(CASE WHEN reversed_at IS NULL THEN 1 END) AS commission_count
    FROM partner_commissions
    WHERE partner_user_id = ?
  `).get(user.id) as { pending: number; paid: number; commission_count: number };
  const commissions = database.prepare(`
    SELECT partner_commissions.amount,partner_commissions.status,partner_commissions.created_at,
      partner_commissions.paid_at,payments.plan_id,commission_payouts.reference AS payout_reference
    FROM partner_commissions
    JOIN payments ON payments.id = partner_commissions.payment_id
    LEFT JOIN commission_payouts ON commission_payouts.id = partner_commissions.payout_id
    WHERE partner_commissions.partner_user_id = ? AND partner_commissions.reversed_at IS NULL
    ORDER BY partner_commissions.created_at DESC LIMIT 100
  `).all(user.id) as CommissionRow[];
  const payouts = database.prepare(`
    SELECT amount,reference,created_at
    FROM commission_payouts
    WHERE partner_user_id = ?
    ORDER BY created_at DESC LIMIT 100
  `).all(user.id) as PayoutRow[];

  return <main className={styles.main}>
    <Link className={styles.back} href="/admin">← 파트너 센터</Link>
    <header className={styles.heading}>
      <div><p className={styles.eyebrow}>PAYOUTS</p><h1>정산 내역</h1></div>
      <p>소개 고객의 멤버십 결제에 따른 수수료 적립과 운영자가 기록한 지급 내역을 확인합니다. 은행 송금은 운영자가 별도로 처리합니다.</p>
    </header>
    <section className={styles.metrics} aria-label="파트너 정산 요약">
      <article className={styles.metric}><span>지급 대기</span><strong>{totals.pending.toLocaleString("ko-KR")}원</strong><small>아직 지급 처리되지 않은 금액</small></article>
      <article className={styles.metric}><span>지급 완료</span><strong>{totals.paid.toLocaleString("ko-KR")}원</strong><small>지급 완료로 기록된 금액</small></article>
      <article className={styles.metric}><span>수수료 적립 건</span><strong>{totals.commission_count.toLocaleString("ko-KR")}</strong><small>취소되지 않은 소개 고객 결제</small></article>
      <article className={styles.metric}><span>지급 건</span><strong>{payouts.length.toLocaleString("ko-KR")}</strong><small>최근 지급 이력 최대 100건</small></article>
    </section>
    <section className={styles.subsection}>
      <h2>수수료 내역</h2>
      {commissions.length ? <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead><tr><th>적립일</th><th>멤버십</th><th>수수료</th><th>상태</th><th>지급일</th></tr></thead>
          <tbody>{commissions.map((commission, index) => <tr key={`${commission.created_at}-${index}`}>
            <td>{new Date(commission.created_at).toLocaleDateString("ko-KR")}</td>
            <td>{isMembershipPlan(commission.plan_id) ? membershipPlans[commission.plan_id].label : commission.plan_id}</td>
            <td>{commission.amount.toLocaleString("ko-KR")}원</td>
            <td>{commission.status === "paid" ? "지급 완료" : "지급 대기"}</td>
            <td>{commission.paid_at ? new Date(commission.paid_at).toLocaleDateString("ko-KR") : "—"}</td>
          </tr>)}</tbody>
        </table>
      </div> : <div className={styles.empty}>수수료 내역이 아직 없습니다.</div>}
    </section>
    <section className={styles.subsection}>
      <h2>지급 이력</h2>
      {payouts.length ? <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead><tr><th>지급일</th><th>지급액</th><th>송금 메모</th></tr></thead>
          <tbody>{payouts.map((payout, index) => <tr key={`${payout.created_at}-${index}`}>
            <td>{new Date(payout.created_at).toLocaleDateString("ko-KR")}</td>
            <td>{payout.amount.toLocaleString("ko-KR")}원</td>
            <td>{payout.reference || "—"}</td>
          </tr>)}</tbody>
        </table>
      </div> : <div className={styles.empty}>지급 이력이 아직 없습니다.</div>}
    </section>
  </main>;
}
