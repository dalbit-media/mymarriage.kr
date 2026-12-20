import { getDatabase } from "../../../lib/database";
import { requireFullAdmin } from "../../../lib/admin";
import styles from "../admin.module.css";

export default async function AdminAuditPage() {
  await requireFullAdmin();
  const entries=getDatabase().prepare(`
    SELECT admin_audit_log.created_at,admin_audit_log.action,admin_audit_log.entity_type,
      admin_audit_log.entity_id,admin_audit_log.details,COALESCE(users.email,users.phone,'관리자 계정') AS administrator
    FROM admin_audit_log LEFT JOIN users ON users.id=admin_audit_log.admin_user_id
    ORDER BY admin_audit_log.created_at DESC LIMIT 500
  `).all() as {created_at:string;action:string;entity_type:string;entity_id:string;details:string;administrator:string}[];
  return <main className={styles.main}>
    <header className={styles.heading}><div><p className={styles.eyebrow}>ADMIN AUDIT LOG</p><h1>관리자 작업 이력</h1></div><p>설정 변경, 프로필 열람 및 수수료 지급 처리 기록</p></header>
    {entries.length?<div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>시각</th><th>관리자</th><th>작업</th><th>대상</th><th>상세</th></tr></thead><tbody>{entries.map((entry,index)=><tr key={`${entry.created_at}-${index}`}><td>{new Date(entry.created_at).toLocaleString("ko-KR")}</td><td>{entry.administrator}</td><td>{entry.action}</td><td>{entry.entity_type} · {entry.entity_id}</td><td><code>{entry.details}</code></td></tr>)}</tbody></table></div>:<div className={styles.empty}>관리자 작업 기록이 없습니다.</div>}
  </main>;
}
