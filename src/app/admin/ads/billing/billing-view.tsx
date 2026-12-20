"use client";

import { WalletCards } from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import PaymentModal from "../../../payment-modal";
import { fairBalanceStorageKey } from "../../../online-fair/fair-data";
import styles from "../../admin.module.css";

const subscribe = (notify: () => void) => {
  window.addEventListener("storage", notify);
  window.addEventListener("na-ui-gyeol:fair-balance", notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener("na-ui-gyeol:fair-balance", notify);
  };
};
const balanceSnapshot = () => localStorage.getItem(fairBalanceStorageKey) ?? "0";
const serverBalance = () => "0";

export default function AdBillingView() {
  const balance = Number(useSyncExternalStore(subscribe, balanceSnapshot, serverBalance));
  const [paymentOpen, setPaymentOpen] = useState(false);

  const addBalance = (amount: number) => {
    localStorage.setItem(fairBalanceStorageKey, String(balance + amount));
    window.dispatchEvent(new Event("na-ui-gyeol:fair-balance"));
  };

  return (
    <main className={styles.main}>
      <Link className={styles.back} href="/admin/ads">← 광고 설정</Link>
      <header className={styles.heading}>
        <div>
          <p className={styles.eyebrow}>AD BILLING</p>
          <h1>결제 및 광고 잔액</h1>
        </div>
        <p>광고 운영에 사용할 잔액을 확인하고 충전할 수 있습니다. 현재는 데모 잔액이며 실제 결제는 발생하지 않습니다.</p>
      </header>
      <section className={styles.metrics} aria-label="광고 잔액">
        <article className={styles.metric}>
          <span><WalletCards aria-hidden="true" /> 사용 가능 잔액</span>
          <strong>{balance.toLocaleString("ko-KR")}원</strong>
          <small>광고 입찰 시 잔액에서 차감됩니다.</small>
        </article>
      </section>
      <section className={styles.subsection}>
        <h2>광고 잔액 충전</h2>
        <div className={styles.panel}>
          <p>충전 금액을 선택해 데모 잔액을 추가합니다. 실제 청구 내역은 아직 제공되지 않습니다.</p>
          <button className={styles.settingsSubmit} type="button" onClick={() => setPaymentOpen(true)}>
            잔액 충전
          </button>
        </div>
      </section>
      <PaymentModal
        open={paymentOpen}
        mode="balance"
        onClose={() => setPaymentOpen(false)}
        onBalanceAdded={addBalance}
      />
    </main>
  );
}
