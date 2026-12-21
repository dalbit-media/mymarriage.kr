import { getAdminRuntimeSettings } from "../../../lib/runtime-settings";
import { requireFullAdmin } from "../../../lib/admin";
import styles from "../admin.module.css";
import SettingsForm from "./settings-form";

export default async function AdminSettingsPage() {
  await requireFullAdmin();
  const settings = getAdminRuntimeSettings();
  const deployment = [
    { key: "PORT", value: process.env.PORT ?? "3003", description: "Server listener; update this in the hosting service and restart the process." },
    { key: "SQLITE_DATABASE_PATH", value: process.env.SQLITE_DATABASE_PATH ?? "data/matchmakerdirect.sqlite", description: "SQLite is opened at process startup; changing this requires deployment-level migration and restart." },
    { key: "NODE_ENV", value: process.env.NODE_ENV ?? "development", description: "Framework runtime mode; controlled by the process manager." },
  ];
  return <main className={styles.main}>
    <header className={styles.heading}><div><p className={styles.eyebrow}>SYSTEM CONFIGURATION</p><h1>초기 설정</h1></div><p>사이트 설정과 OAuth·Toss·OpenRouter 키를 관리합니다. 비밀 값은 저장 후 표시되지 않지만 데이터베이스에 저장되므로 환경 변수 사용을 권장합니다. 변경 내역은 감사 로그에 기록됩니다.</p></header>
    <SettingsForm initialSettings={settings} deployment={deployment}/>
  </main>;
}
