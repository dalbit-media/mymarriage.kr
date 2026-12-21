import { requireFullAdmin } from "../../../lib/admin";
import { getDatabase } from "../../../lib/database";
import styles from "../admin.module.css";
import PromotionManager from "./promotion-manager";

export default async function AdminPromotionsPage() {
  await requireFullAdmin();
  const database = getDatabase();
  const rows = database.prepare(`
    SELECT promo_codes.code, promo_codes.discount_percent, promo_codes.active, promo_codes.created_at,
      promo_codes.partner_user_id, COALESCE(users.email, users.phone, promo_codes.partner_user_id) AS partner_account,
      COUNT(CASE WHEN payments.status = 'paid' THEN 1 END) AS paid_uses
    FROM promo_codes
    LEFT JOIN users ON users.id = promo_codes.partner_user_id
    LEFT JOIN payment_promotions ON payment_promotions.code = promo_codes.code
    LEFT JOIN payments ON payments.id = payment_promotions.payment_id
    GROUP BY promo_codes.code ORDER BY promo_codes.created_at DESC, promo_codes.code
  `).all() as { code:string;discount_percent:number;active:number;created_at:string;partner_user_id:string|null;partner_account:string|null;paid_uses:number }[];
  const promotions = rows.map(row=>({...row}));
  const partners = (database.prepare("SELECT partners.user_id, COALESCE(users.email, users.phone, users.id) AS account FROM partners JOIN users ON users.id = partners.user_id ORDER BY account").all() as { user_id:string;account:string }[]).map(row=>({...row}));
  return <main className={styles.main}>
    <header className={styles.heading}><div><p className={styles.eyebrow}>PROMOTIONS</p><h1>프로모션 코드</h1></div><p>멤버십 결제에 적용할 할인 코드를 만들고 사용 여부를 관리합니다.</p></header>
    <p className={styles.deploymentNote}>파트너별 코드는 5~30%를 5% 단위로 설정하며 기간 할인 후 추가 적용됩니다. 코드가 적용된 결제의 커미션은 해당 파트너에게 적립됩니다. 기존 미연결·규격 외 코드는 새 결제에 사용할 수 없지만 기존 주문과 내역은 유지됩니다. 할인율 변경 또는 비활성화 전 생성된 주문은 기존 금액으로 유지됩니다.</p>
    <PromotionManager promotions={promotions} partners={partners}/>
  </main>;
}
