import type { Metadata } from "next";
import Link from "next/link";
import styles from "./launch-state.module.css";

export const metadata:Metadata={title:"페이지를 찾을 수 없습니다",robots:{index:false,follow:false}};

export default function NotFound() {
  return <main className={styles.page}><section className={styles.panel}><p className={styles.eyebrow}>404 · PAGE NOT FOUND</p><h1>찾으시는 페이지가 없어요</h1><p>주소가 바뀌었거나 페이지가 이동되었을 수 있습니다. 홈이나 결혼 이야기에서 다시 둘러보세요.</p><div className={styles.actions}><Link href="/">홈으로</Link><Link href="/stories">결혼 이야기</Link></div></section></main>;
}
