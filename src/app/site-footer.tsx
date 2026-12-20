import Link from "next/link";
import BrandLogo from "./brand-logo";
import { company } from "./site-config";
import styles from "./site-footer.module.css";

export default function SiteFooter() {
  return <footer className={styles.footer}>
    <div className={styles.top}>
      <div><BrandLogo className={styles.brand}/><p>진지한 마음이 가볍게 소비되지 않도록.</p></div>
      <nav aria-label="하단 메뉴"><Link href="/">홈</Link><Link href="/stories">결혼 이야기</Link><Link href="/online-fair">온라인 박람회</Link><Link href="/profile">무료 익명 프로필 만들기</Link><Link href="/partner">파트너</Link><Link href="/ir">IR 자료</Link></nav>
    </div>
    <div className={styles.company}>
      <strong>{company.legalName}</strong>
      <span>대표 {company.representative}</span>
      <span>사업자등록번호 {company.registrationNumber}</span>
      <span>통신판매업 신고 {company.mailOrderNumber}</span>
      <address>{company.address}</address>
      <a href={`tel:${company.telephone.replaceAll("-","")}`}>고객센터 {company.telephone}</a>
      <a href={`mailto:${company.email}`}>{company.email}</a>
    </div>
    <small>© 2026 {company.legalName}. All rights reserved. · 표시된 사업자 정보는 출시 전 교체할 예시 정보입니다.</small>
  </footer>;
}
