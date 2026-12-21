import Link from "next/link";
import { requireFullAdmin } from "../../../lib/admin";
import { getDatabase } from "../../../lib/database";
import { purgeSupportData } from "../../../lib/support";
import styles from "../admin.module.css";
import SupportManager from "./support-manager";

export default async function AdminSupportPage() {
  await requireFullAdmin();
  const database = getDatabase();
  purgeSupportData(database);
  const knowledge = (database.prepare("SELECT id,question,keywords,answer,active,created_at FROM support_knowledge ORDER BY created_at DESC").all() as {id:string;question:string;keywords:string;answer:string;active:number;created_at:string}[]).map(row=>({...row}));
  const feedback = (database.prepare("SELECT id,question,answer,created_at FROM support_feedback ORDER BY created_at DESC LIMIT 100").all() as {id:string;question:string;answer:string;created_at:string}[]).map(row=>({...row}));
  return <main className={styles.main}>
    <header className={styles.heading}><div><p className={styles.eyebrow}>CUSTOMER SUPPORT</p><h1>고객지원 답변</h1></div><p>검토한 답변을 먼저 제공하고, 필요하면 선택적으로 AI 일반 안내를 사용합니다.</p></header>
    <p className={styles.deploymentNote}>답변은 모든 방문자에게 공개됩니다. 제공받은 대화에서 개인정보를 제거하고 사실을 확인한 후 등록하세요. AI 모델을 학습시키지 않으며, 등록된 답변을 검색해 사용합니다. 외부 AI에는 고정된 문의 주제와 기본 공개 안내만 전달합니다. 동의받은 대화는 30일 이후 지원 요청 또는 이 페이지 접속 시 정리됩니다. <Link href="/admin/settings">AI와 질문 수 설정 →</Link></p>
    <SupportManager knowledge={knowledge} feedback={feedback}/>
  </main>;
}
