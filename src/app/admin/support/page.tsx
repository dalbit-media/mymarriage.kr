import Link from "next/link";
import { requireFullAdmin } from "../../../lib/admin";
import { getDatabase } from "../../../lib/database";
import { purgeSupportData } from "../../../lib/support";
import { supportWeeklyReport, supportWeekStart } from "../../../lib/support-conversations";
import styles from "../admin.module.css";
import SupportManager from "./support-manager";

export default async function AdminSupportPage() {
  await requireFullAdmin();
  const database = getDatabase();
  purgeSupportData(database);
  const knowledge = (database.prepare("SELECT id,question,keywords,answer,active,created_at FROM support_knowledge ORDER BY created_at DESC").all() as {id:string;question:string;keywords:string;answer:string;active:number;created_at:string}[]).map(row=>({...row}));
  const feedback = (database.prepare("SELECT id,question,answer,created_at FROM support_feedback ORDER BY created_at DESC LIMIT 100").all() as {id:string;question:string;answer:string;created_at:string}[]).map(row=>({...row}));
  const weekly = supportWeeklyReport(database);
  const weekEnd = supportWeekStart();
  const weekStart = new Date(weekEnd.getTime()-7*24*60*60*1000);
  const candidates = database.prepare(`
    SELECT question, COUNT(*) AS count FROM support_turns
    WHERE created_at >= ? AND created_at < ? AND source IN ('human','error') AND length(question) <= 200
    GROUP BY question ORDER BY count DESC, MAX(created_at) DESC LIMIT 50
  `).all(weekStart.toISOString(),weekEnd.toISOString()) as {question:string;count:number}[];
  const conversations = database.prepare(`
    SELECT t.id,t.question,t.answer,t.source,t.created_at,c.rating
    FROM support_turns t JOIN support_conversations c ON c.id=t.conversation_id
    ORDER BY t.id DESC LIMIT 100
  `).all() as {id:number;question:string;answer:string;source:string;created_at:string;rating:number|null}[];
  return <main className={styles.main}>
    <header className={styles.heading}><div><p className={styles.eyebrow}>CUSTOMER SUPPORT</p><h1>고객지원 답변</h1></div><p>검토한 답변을 먼저 제공하고, 필요하면 선택적으로 AI 일반 안내를 사용합니다.</p></header>
    <p className={styles.deploymentNote}>새 동의를 받은 대화만 서버에 저장됩니다. 대화와 별점은 30일 이후 지원 요청 또는 이 페이지 접속 시 정리됩니다. 주간 지표와 검토 대기 질문은 접속할 때 갱신됩니다. AI 모델을 자동 재학습하지 않습니다. 대사 개선 시 개인정보를 제거하고 사실을 확인한 뒤 공개 답변으로 등록하세요. 외부 AI에는 고정된 문의 주제와 기본 공개 안내만 전달합니다. <Link href="/admin/settings">AI와 질문 수 설정 →</Link></p>
    <section className={styles.subsection}><h2>주간 상담 개선 지표</h2><p className={styles.deploymentNote}>한국 시간 월요일 기준 · 대화와 별점은 시작 주 기준, 답변 유형은 질문 주 기준입니다. 가장 오래된 주는 보관 기간 때문에 일부만 포함될 수 있습니다.</p>
      <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>주 시작</th><th>대화</th><th>질문</th><th>준비된 답변</th><th>추가 안내·오류</th><th>평가 수</th><th>평균 별점</th><th>전주 대비</th><th>4~5점</th></tr></thead><tbody>{weekly.map((week,index)=>{
        const previous = weekly[index+1];
        const change = week.rated && previous?.rated ? week.rating_sum/week.rated-previous.rating_sum/previous.rated : null;
        return <tr key={week.start}><td>{new Date(week.start).toLocaleDateString("ko-KR",{timeZone:"Asia/Seoul"})}</td><td>{week.conversations}</td><td>{week.turns}</td><td>{week.scripted} ({week.turns?Math.round(week.scripted/week.turns*100):0}%)</td><td>{week.unresolved}</td><td>{week.rated}</td><td>{week.rated?(week.rating_sum/week.rated).toFixed(1):"—"}</td><td>{change===null?"—":`${change>0?"+":""}${change.toFixed(1)}`}</td><td>{week.rated?`${Math.round(week.positive/week.rated*100)}%`:"—"}</td></tr>;
      })}</tbody></table></div>
    </section>
    <SupportManager knowledge={knowledge} feedback={feedback} candidates={candidates} conversations={conversations}/>
  </main>;
}
