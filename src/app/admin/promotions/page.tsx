import { requireFullAdmin } from "../../../lib/admin";
import { getDatabase } from "../../../lib/database";
import styles from "../admin.module.css";
import PromotionManager from "./promotion-manager";

export default async function AdminPromotionsPage() {
  await requireFullAdmin();
  const rows = getDatabase().prepare(`
    SELECT promo_codes.code, promo_codes.discount_percent, promo_codes.active, promo_codes.created_at,
      COUNT(CASE WHEN payments.status = 'paid' THEN 1 END) AS paid_uses
    FROM promo_codes
    LEFT JOIN payment_promotions ON payment_promotions.code = promo_codes.code
    LEFT JOIN payments ON payments.id = payment_promotions.payment_id
    GROUP BY promo_codes.code ORDER BY promo_codes.created_at DESC, promo_codes.code
  `).all() as { code:string;discount_percent:number;active:number;created_at:string;paid_uses:number }[];
  const promotions = rows.map(row=>({...row}));
  return <main className={styles.main}>
    <header className={styles.heading}><div><p className={styles.eyebrow}>PROMOTIONS</p><h1>프로모션 코드</h1></div><p>멤버십 결제에 적용할 할인 코드를 만들고 사용 여부를 관리합니다.</p></header>
    <p className={styles.deploymentNote}>코드는 멤버십에 횟수 제한 없이 재사용할 수 있으며 광고 잔액에는 적용되지 않습니다. 코드와 할인율은 생성 후 수정할 수 없으며, 비활성화 전 생성된 주문은 기존 할인 금액으로 유지됩니다.</p>
    <PromotionManager promotions={promotions}/>
  </main>;
}
