import Link from "next/link";
import { redirect } from "next/navigation";
import { getDatabase } from "../../lib/database";
import { getCurrentUser } from "../../lib/session";
import JoinButton from "./join-button";
import styles from "./partner.module.css";

export default async function PartnerPage() {
  const user = await getCurrentUser();
  if (user && getDatabase().prepare("SELECT 1 FROM partners WHERE user_id = ?").get(user.id)) redirect("/admin");

  return <main className={styles.main}>
    <p>PARTNER PROGRAM</p>
    <h1>파트너 고객 소개 프로그램</h1>
    <p>소개 링크를 통해 신규 회원을 모집하고, 소개 고객의 가입·프로필 작성·멤버십 결제와 정산 현황을 파트너 센터에서 확인할 수 있습니다.</p>
    <div className={styles.notice}>파트너가 소개한 회원의 멤버십 결제가 확인되면 기본 커미션이 적립됩니다. 소개 고객 현황과 지급 내역은 파트너 등록 후 파트너 센터에서 관리할 수 있습니다.</div>
    {!user ? <Link href="/signup">로그인 또는 회원가입</Link> : <JoinButton />}
  </main>;
}
