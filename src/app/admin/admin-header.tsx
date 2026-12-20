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
  ["/admin/payments", "결제"],
  ["/admin/commissions", "수수료"],
  ["/admin/settings", "설정"],
  ["/admin/audit", "관리자 이력"],
  ["/admin/users", "사용자"],
  ["/admin/growth", "성장"],
  ["/admin/activity", "활동"],
  ["/admin/telemetry", "텔레메트리"],
  ["/admin/risk", "위험"],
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
  adManagerOnly,
  partnerCenterView,
}: {
  admin: boolean;
  adManagerOnly: boolean;
  partnerCenterView: boolean;
}) {
  const pathname = usePathname();
  const adManagementView =
    adManagerOnly || (admin && !partnerCenterView && pathname.startsWith("/admin/ads"));
  const navigation = adManagementView
    ? adManagementNavigation
    : partnerCenterView
      ? partnerNavigation
      : adminNavigation;

  return (
    <header className={styles.header}>
      <BrandLogo admin partnerCenter={partnerCenterView} adManagement={adManagementView} />
      <nav
        aria-label={
          partnerCenterView
            ? "파트너 메뉴"
            : adManagementView
              ? "광고 관리 메뉴"
              : "관리자 메뉴"
        }
      >
        {navigation.map(([href, label]) => (
          <Link href={href} key={href}>
            {label}
          </Link>
        ))}
      </nav>
      {admin && (
        <div className={styles.headerActions}>
          {adManagementView ? (
            <Link className={styles.actionButton} href="/admin">
              전체 관리자 모드로 돌아가기
            </Link>
          ) : (
            <>
              {!partnerCenterView && (
                <Link className={styles.actionButton} href="/admin/ads">
                  광고 관리
                </Link>
              )}
              <form className={styles.modeToggle} action={setAdminMode}>
                <input type="hidden" name="mode" value={partnerCenterView ? "full" : "partner"} />
                <button type="submit">
                  {partnerCenterView ? "전체 관리자 모드 열기" : "파트너 센터"}
                </button>
              </form>
            </>
          )}
        </div>
      )}
    </header>
  );
}
