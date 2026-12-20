import Link from "next/link";
import { requireFullAdmin } from "../../../lib/admin";
import { getDatabase } from "../../../lib/database";
import ReportStatusControl from "./report-status";
import styles from "../admin.module.css";

type ReportRow = {
  id: string;
  conversation_id: string;
  reporter_name: string;
  reported_name: string;
  reason: string;
  details: string;
  status: "pending" | "reviewed" | "actioned" | "dismissed";
  created_at: string;
  last_message: string | null;
};

const reasons: Record<string, string> = {
  spam: "스팸·홍보",
  harassment: "괴롭힘·불쾌한 메시지",
  inappropriate: "부적절한 사진·내용",
  impersonation: "사칭·허위 정보",
  other: "기타",
};

export default async function ConversationReportsPage() {
  await requireFullAdmin();
  const reports = getDatabase().prepare(`
    SELECT reports.id, reports.conversation_id, reports.reason, reports.details, reports.status, reports.created_at,
           COALESCE(NULLIF(json_extract(reporter.data, '$.nickname'), ''), '익명 회원') AS reporter_name,
           COALESCE(NULLIF(json_extract(reported.data, '$.nickname'), ''), '익명 회원') AS reported_name,
           (SELECT body FROM conversation_messages
            WHERE conversation_id = reports.conversation_id
            ORDER BY created_at DESC, id DESC LIMIT 1) AS last_message
    FROM conversation_reports reports
    LEFT JOIN profiles reporter ON reporter.user_id = reports.reporter_user_id
    LEFT JOIN profiles reported ON reported.user_id = reports.reported_user_id
    ORDER BY CASE reports.status WHEN 'pending' THEN 0 WHEN 'reviewed' THEN 1 ELSE 2 END, reports.created_at DESC
    LIMIT 200
  `).all() as ReportRow[];

  return <main className={styles.main}>
    <Link className={styles.back} href="/admin">← 운영 개요</Link>
    <header className={styles.heading}><div><p className={styles.eyebrow}>SAFETY CENTER</p><h1>대화 신고 검토</h1></div><p>신고 접수 시 해당 회원 간 메시지는 즉시 차단됩니다. 검토 결과와 필요한 조치를 기록해 주세요.</p></header>
    {reports.length?<div className={styles.tableWrap}><table className={styles.table}>
      <thead><tr><th>신고자</th><th>신고 대상</th><th>사유</th><th>상세 내용</th><th>최근 메시지</th><th>접수 시각</th><th>처리</th></tr></thead>
      <tbody>{reports.map((report)=><tr key={report.id}>
        <td>{report.reporter_name}</td>
        <td>{report.reported_name}</td>
        <td>{reasons[report.reason]??report.reason}</td>
        <td><details className={styles.reportText}><summary>{report.details?"내용 확인":"상세 내용 없음"}</summary><p>{report.details||"상세 설명을 입력하지 않았습니다."}</p></details></td>
        <td><details className={styles.reportText}><summary>{report.last_message?"최근 메시지":"대화 내용 없음"}</summary><p>{report.last_message??"메시지가 없습니다."}</p></details></td>
        <td>{new Date(report.created_at).toLocaleString("ko-KR")}</td>
        <td><ReportStatusControl reportId={report.id} initialStatus={report.status}/></td>
      </tr>)}</tbody>
    </table></div>:<div className={styles.empty}>접수된 신고가 없습니다.</div>}
  </main>;
}
