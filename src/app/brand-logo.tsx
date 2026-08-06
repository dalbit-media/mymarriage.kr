import { HeartHandshake } from "lucide-react";
import Link from "next/link";
import styles from "./brand-logo.module.css";

export default function BrandLogo({ className = "" }: { className?: string }) {
  return (
    <Link className={`${styles.brand} ${className}`} href="/" aria-label="나의결혼 홈">
      <span className={styles.mark} aria-hidden="true"><HeartHandshake /></span>
      <span>나의결혼</span>
    </Link>
  );
}