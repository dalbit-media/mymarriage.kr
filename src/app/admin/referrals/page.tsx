import Link from "next/link";
import { getDatabase } from "../../../lib/database";
import { requirePartner } from "../../../lib/partner-access";
import styles from "../admin.module.css";

const pageSize = 50;

type ReferralRow = {
  nickname: string;
  referred_at: string;
  profile_complete: number;
  membership_paid: number;
};

export default async function PartnerReferralsPage({ searchParams }: PageProps<"/admin/referrals">) {
  const user = await requirePartner();
  const search = await searchParams;
  const page = Math.max(1, Number.parseInt(typeof search.page === "string" ? search.page : "1", 10) || 1);
  const database = getDatabase();
  const total = (database.prepare("SELECT COUNT(*) AS count FROM referrals WHERE partner_user_id = ?").get(user.id) as { count: number }).count;
  const referrals = database.prepare(`
    SELECT
      COALESCE(NULLIF(json_extract(profiles.data, '$.nickname'), ''), '익명 회원') AS nickname,
      referrals.created_at AS referred_at,
      CASE WHEN profiles.user_id IS NULL THEN 0 ELSE 1 END AS profile_complete,
      EXISTS (
        SELECT 1 FROM payments
        WHERE payments.user_id = referrals.user_id
          AND payments.partner_user_id = referrals.partner_user_id
          AND payments.status = 'paid'
      ) AS membership_paid
    FROM referrals
    LEFT JOIN profiles ON profiles.user_id = referrals.user_id
    WHERE referrals.partner_user_id = ?
    ORDER BY referrals.created_at DESC
    LIMIT ? OFFSET ?
  `).all(user.id, pageSize, (page - 1) * pageSize) as ReferralRow[];
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const pageHref = (nextPage: number) => `/admin/referrals?${new URLSearchParams({ page: String(nextPage) })}`;

  return <main className={styles.main}>
    <Link className={styles.back} href="/admin">← 파트너 센터</Link>
    <header className={styles.heading}>
      <div><p className={styles.eyebrow}>소개 고객</p><h1>소개 고객 내역</h1></div>
      <p>소개 고객 {total.toLocaleString("ko-KR")}명 · 닉네임과 가입·프로필·결제 상태만 표시합니다. 연락처와 상세 프로필은 비공개입니다.</p>
    </header>
    {referrals.length ? <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead><tr><th>닉네임</th><th>가입일</th><th>프로필</th><th>멤버십</th></tr></thead>
        <tbody>{referrals.map((referral, index) => <tr key={`${referral.referred_at}-${index}`}>
          <td>{referral.nickname}</td>
          <td>{new Date(referral.referred_at).toLocaleDateString("ko-KR")}</td>
          <td>{referral.profile_complete ? "작성 완료" : "작성 전"}</td>
          <td>{referral.membership_paid ? "결제 완료" : "미결제"}</td>
        </tr>)}</tbody>
      </table>
    </div> : <div className={styles.empty}>소개 고객 내역이 없습니다.</div>}
    <nav className={styles.pagination} aria-label="소개 고객 페이지">
      <span>{page} / {pages} 페이지</span>
      {page > 1 && <Link href={pageHref(page - 1)}>이전</Link>}
      {page < pages && <Link href={pageHref(page + 1)}>다음</Link>}
    </nav>
  </main>;
}
