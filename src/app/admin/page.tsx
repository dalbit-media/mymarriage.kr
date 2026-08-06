import Link from "next/link";
import { getAdminOverview } from "../../lib/admin-analytics";
import styles from "./admin.module.css";

export default function AdminPage(){
  const {metrics,recentEvents,daily}=getAdminOverview();
  return <main className={styles.main}>
    <header className={styles.heading}><div><p className={styles.eyebrow}>PLATFORM CONTROL CENTER</p><h1>운영 개요</h1></div><p>가입부터 프로필, 관심, 결제와 광고 전환까지 핵심 흐름을 한곳에서 확인합니다. 각 카드를 선택하면 세부 데이터로 이동합니다.</p></header>
    <section className={styles.metrics}>{metrics.map(metric=><Link className={styles.metric} href={metric.href} key={metric.label}><span>{metric.label}</span><strong>{metric.value.toLocaleString()}</strong><small>{metric.note}</small></Link>)}</section>
    <div className={styles.panels}><section className={styles.panel}><h2>최근 7일 이벤트</h2><ul>{recentEvents.length?recentEvents.map((row,index)=><li key={`${row.event}-${row.source}-${index}`}><span>{String(row.event)} · {String(row.source||"direct")}</span><b>{Number(row.count).toLocaleString()}</b></li>):<li><span>아직 수집된 이벤트가 없습니다.</span><b>0</b></li>}</ul></section><section className={styles.panel}><h2>최근 가입 추이</h2><ul>{daily.length?daily.map(row=><li key={String(row.day)}><span>{String(row.day)}</span><b>{Number(row.signups).toLocaleString()}명</b></li>):<li><span>최근 14일 신규 가입이 없습니다.</span><b>0</b></li>}</ul></section></div>
  </main>;
}
