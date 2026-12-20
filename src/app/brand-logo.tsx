import Image from "next/image";
import Link from "next/link";
import styles from "./brand-logo.module.css";

export default function BrandLogo({ className = "", admin = false, partnerCenter = false, adManagement = false }: { className?: string; admin?: boolean; partnerCenter?: boolean; adManagement?: boolean }) {
  return (
    <Link className={`${styles.brand} ${className}`} href={admin ? "/admin" : "/"} aria-label={partnerCenter ? "파트너 센터 홈" : adManagement ? "Ad Management 홈" : admin ? "나의결혼 운영 홈" : "나의결혼 홈"}>
      <Image className={styles.mark} src="/brand-mark.svg" width={36} height={36} alt="" />
      <span>{partnerCenter ? "파트너 센터" : adManagement ? "Ad Management" : `나의결혼${admin ? " 운영" : ""}`}</span>
    </Link>
  );
}