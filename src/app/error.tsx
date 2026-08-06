"use client";

import Link from "next/link";
import styles from "./launch-state.module.css";

export default function GlobalError({reset}:{error:Error&{digest?:string};reset:()=>void}) {
  return <main className={styles.page}><section className={styles.panel}><p className={styles.eyebrow}>TEMPORARY ERROR</p><h1>잠시 연결이 원활하지 않아요</h1><p>입력하신 내용은 그대로 두고 다시 시도해 주세요. 문제가 계속되면 홈으로 돌아가 잠시 후 이용해 주세요.</p><div className={styles.actions}><button type="button" onClick={reset}>다시 시도</button><Link href="/">홈으로</Link></div></section></main>;
}
