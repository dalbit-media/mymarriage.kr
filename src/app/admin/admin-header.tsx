"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import BrandLogo from "../brand-logo";
import { setAdminMode } from "./actions";
import styles from "./admin.module.css";

const adminNavigation = [
  ["/admin", "개요"],
  ["/admin/profiles", "프로필"],
  ["/admin/partners", "파트너"],
  ["/admin/manage", "운영·설정"],
] as const;

const partnerNavigation = [
  ["/admin", "개요"],
  ["/admin/referrals", "소개 고객"],
  ["/admin/payouts", "정산"],
] as const;

const adManagementNavigation = [
  ["/admin/ads", "광고 설정"],
  ["/admin/ads/billing", "결제 및 잔액"],
] as const;

export default function AdminHeader({
  admin,
  adManager,
  partner,
  partnerCenterView,
}: {
  admin: boolean;
  adManager: boolean;
  partner: boolean;
  partnerCenterView: boolean;
}) {
  const pathname = usePathname();
  const adManagementView =
    (adManager || (admin && !partnerCenterView)) && pathname.startsWith("/admin/ads");
  const navigation = adManagementView
    ? adManagementNavigation
    : partnerCenterView
      ? partnerNavigation
      : adminNavigation;

  return (
    <header className={styles.header}>
      <BrandLogo admin partnerCenter={partnerCenterView && !adManagementView} adManagement={adManagementView} />
      <nav
        aria-label={
          adManagementView
            ? "광고 관리 메뉴"
            : partnerCenterView
              ? "파트너 메뉴"
              : "관리자 메뉴"
        }
      >
        {navigation.map(([href, label]) => (
          <Link href={href} key={href}>
            {label}
          </Link>
        ))}
      </nav>
      <div className={styles.headerActions}>
        {admin && !adManagementView && (
          <>
            {!partnerCenterView && (
              <Link className={styles.actionButton} href="/admin/ads">광고 관리</Link>
            )}
            <form className={styles.modeToggle} action={setAdminMode}>
              <input type="hidden" name="mode" value={partnerCenterView ? "full" : "partner"} />
              <button type="submit">{partnerCenterView ? "전체 관리자 모드 열기" : "파트너 센터"}</button>
            </form>
          </>
        )}
        {!admin && adManager && partner && (
          <Link className={styles.actionButton} href={adManagementView ? "/admin" : "/admin/ads"}>{adManagementView ? "파트너 센터" : "광고 관리"}</Link>
        )}
        {admin && adManagementView && <Link className={styles.actionButton} href="/admin">돌아가기</Link>}
        <form className={styles.modeToggle} action="/api/auth/logout" method="post"><button type="submit">로그아웃</button></form>
      </div>
    </header>
  );
}
