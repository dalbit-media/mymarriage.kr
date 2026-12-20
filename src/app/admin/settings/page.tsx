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
    <header className={styles.heading}><div><p className={styles.eyebrow}>SYSTEM CONFIGURATION</p><h1>초기 설정</h1></div><p>사이트 설정과 OAuth·Toss 키를 관리합니다. 비밀 값은 저장 후 다시 표시되지 않으며, 설정 변경 내역은 감사 로그에 기록됩니다.</p></header>
    <SettingsForm initialSettings={settings} deployment={deployment}/>
  </main>;
}
