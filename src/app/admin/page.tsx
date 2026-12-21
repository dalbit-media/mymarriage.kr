import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdminOverview } from "../../lib/admin-analytics";
import { isAdmin, isAdManager, requireAdmin } from "../../lib/admin";
import { getDatabase } from "../../lib/database";
import { isPartner } from "../../lib/partner-access";
import { getCurrentUser } from "../../lib/session";
import { isFullAdminMode } from "../../lib/admin-view";
import { getSiteUrl } from "../site-config";
import ShareButton from "../share-button";
import CopyPromoCode from "./copy-promo-code";
import styles from "./admin.module.css";

type PartnerSummary = {
  referral_count: number;
  completed_profiles: number;
  paying_users: number;
  pending_commission: number;
  paid_commission: number;
};

type RecentReferral = {
  nickname: string;
  created_at: string;
  profile_complete: number;
  membership_paid: number;
};

function PartnerDashboard({ userId }: { userId: string }) {
  const database = getDatabase();
  const summary = database.prepare(`
    SELECT
      (SELECT COUNT(*) FROM referrals WHERE partner_user_id = ?) AS referral_count,
      (SELECT COUNT(*) FROM referrals JOIN profiles ON profiles.user_id = referrals.user_id WHERE referrals.partner_user_id = ?) AS completed_profiles,
      (SELECT COUNT(DISTINCT user_id) FROM payments WHERE partner_user_id = ? AND status = 'paid') AS paying_users,
      (SELECT COALESCE(SUM(amount), 0) FROM partner_commissions WHERE partner_user_id = ? AND status = 'pending' AND reversed_at IS NULL) AS pending_commission,
      (SELECT COALESCE(SUM(amount), 0) FROM partner_commissions WHERE partner_user_id = ? AND status = 'paid' AND reversed_at IS NULL) AS paid_commission
  `).get(userId, userId, userId, userId, userId) as PartnerSummary;
  const partner = database.prepare("SELECT code, commission_percent + commission_fraction_quarters / 4.0 AS commission_percent FROM partners WHERE user_id = ?").get(userId) as { code: string; commission_percent: number } | undefined;
  const promo = database.prepare(`
    SELECT code, discount_percent FROM promo_codes
    WHERE partner_user_id = ? AND active = 1 AND discount_percent BETWEEN 5 AND 30 AND discount_percent % 5 = 0
      AND length(code) BETWEEN 3 AND 32 AND code NOT GLOB '*[^A-Z0-9]*'
    ORDER BY created_at DESC, rowid DESC LIMIT 1
  `).get(userId) as { code: string; discount_percent: number } | undefined;
  const invitationUrl = partner ? `${getSiteUrl()}/r/${partner.code}${promo ? `?promo=${encodeURIComponent(promo.code)}` : ""}` : "";
  const recentReferrals = database.prepare(`
    SELECT
      COALESCE(NULLIF(json_extract(profiles.data, '$.nickname'), ''), '익명 회원') AS nickname,
      referrals.created_at,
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
    LIMIT 5
  `).all(userId) as RecentReferral[];
  const metrics = [
    { label: "소개 고객", value: summary.referral_count, note: "파트너 링크를 통한 신규 가입", href: "/admin/referrals" },
    { label: "프로필 작성", value: summary.completed_profiles, note: "프로필 등록 완료", href: "/admin/referrals" },
    { label: "결제 회원", value: summary.paying_users, note: "유료 멤버십 결제", href: "/admin/referrals" },
    { label: "정산 대기", value: `${summary.pending_commission.toLocaleString("ko-KR")}원`, note: `지급 완료 ${summary.paid_commission.toLocaleString("ko-KR")}원`, href: "/admin/payouts" },
  ];

  return <main className={styles.main}>
    <header className={styles.heading}>
      <div><p className={styles.eyebrow}>파트너 센터</p><h1>파트너 센터</h1></div>
      <p>{partner ? <>내 소개 링크 <code>{invitationUrl}</code> · 내 커미션 {partner.commission_percent}% · </> : <>파트너 계정이 아직 연결되지 않았습니다. <Link href="/partner">파트너 등록</Link> · </>}<Link href="/admin/referrals">소개 고객 관리</Link></p>
    </header>
    {partner && <>{promo ? <><p>내 프로모션 코드 · 추가 {promo.discount_percent}% 할인</p><CopyPromoCode code={promo.code}/></> : <p>사용 가능한 프로모션 코드가 없습니다. 관리자에게 문의해 주세요.</p>}<ShareButton title="나의결혼 · 좋은 인연의 시작" description="합리적인 비용으로 진지한 만남을 시작해 보세요." path={invitationUrl}/></>}
    <section className={styles.metrics} aria-label="파트너 성과 요약">
      {metrics.map((metric) => <Link className={styles.metric} href={metric.href} key={metric.label}>
        <span>{metric.label}</span><strong>{typeof metric.value === "number" ? metric.value.toLocaleString("ko-KR") : metric.value}</strong><small>{metric.note}</small>
      </Link>)}
    </section>
    <div className={styles.panels}>
      <section className={styles.panel}>
        <h2>최근 소개 고객</h2>
        {recentReferrals.length ? <ul>{recentReferrals.map((referral, index) => <li key={`${referral.created_at}-${index}`}>
          <span>{referral.nickname} · {referral.profile_complete ? "프로필 작성" : "프로필 미작성"}</span>
          <b>{referral.membership_paid ? "결제 완료" : "미결제"}</b>
        </li>)}</ul> : <p>아직 소개 고객이 없습니다.</p>}
        <Link className={styles.back} href="/admin/referrals">소개 고객 전체 보기 →</Link>
      </section>
      <section className={styles.panel}>
        <h2>정산 현황</h2>
        <ul>
          <li><span>지급 대기</span><b>{summary.pending_commission.toLocaleString("ko-KR")}원</b></li>
          <li><span>지급 완료</span><b>{summary.paid_commission.toLocaleString("ko-KR")}원</b></li>
        </ul>
        <Link className={styles.back} href="/admin/payouts">정산 내역 보기 →</Link>
      </section>
    </div>
    <p className={styles.partnerPrivacyNote}>소개 고객의 상세 프로필과 연락처는 파트너 센터에 표시되지 않습니다.</p>
  </main>;
}

export default async function AdminPage() {
  const user = await getCurrentUser();
  const admin = user ? isAdmin(user) : false;
  if (user && !admin && !isPartner(user) && isAdManager(user)) redirect("/admin/ads");
  if (user && admin && !(await isFullAdminMode(user.id))) return <PartnerDashboard userId={user.id} />;
  if (user && !admin && isPartner(user)) return <PartnerDashboard userId={user.id} />;
  await requireAdmin();
  const { metrics, recentEvents, daily } = getAdminOverview();
  return <main className={styles.main}>
    <header className={styles.heading}><div><p className={styles.eyebrow}>PLATFORM CONTROL CENTER</p><h1>운영 개요</h1></div><div><p>가입부터 프로필, 관심, 결제와 광고 전환까지 핵심 흐름을 한곳에서 확인합니다. 각 카드를 선택하면 세부 데이터로 이동합니다.</p><Link className={styles.reportLink} href="/admin/reports">대화 신고 검토 →</Link></div></header>
    <section className={styles.metrics}>{metrics.map(metric=><Link className={styles.metric} href={metric.href} key={metric.label}><span>{metric.label}</span><strong>{metric.value.toLocaleString()}</strong><small>{metric.note}</small></Link>)}</section>
    <div className={styles.panels}><section className={styles.panel}><h2>최근 7일 이벤트</h2><ul>{recentEvents.length?recentEvents.map((row,index)=><li key={`${row.event}-${row.source}-${index}`}><span>{String(row.event)} · {String(row.source||"direct")}</span><b>{Number(row.count).toLocaleString()}</b></li>):<li><span>아직 수집된 이벤트가 없습니다.</span><b>0</b></li>}</ul></section><section className={styles.panel}><h2>최근 가입 추이</h2><ul>{daily.length?daily.map(row=><li key={String(row.day)}><span>{String(row.day)}</span><b>{Number(row.signups).toLocaleString()}명</b></li>):<li><span>최근 14일 신규 가입이 없습니다.</span><b>0</b></li>}</ul></section></div>
  </main>;
}
