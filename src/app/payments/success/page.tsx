"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import styles from "../../payment-modal.module.css";

export default function PaymentSuccessPage() {
  const started = useRef(false);
  const [message, setMessage] = useState("결제 승인 결과를 확인하고 있어요.");
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const parameters = new URLSearchParams(window.location.search);
    const paymentKey = parameters.get("paymentKey");
    const orderId = parameters.get("orderId");
    const amount = Number(parameters.get("amount"));
    if (!paymentKey || !orderId || !Number.isSafeInteger(amount) || amount < 1) {
      void Promise.resolve().then(() => {
        setMessage("결제 승인 정보가 올바르지 않습니다. 고객센터에 문의해 주세요.");
        setFailed(true);
      });
      return;
    }
    void fetch("/api/payments/confirm", {
      method: "POST",
      headers: { "content-type": "application/json", "x-mymarriage-request": "1" },
      body: JSON.stringify({ paymentKey, orderId, amount }),
    }).then(async response => {
      const result = await response.json() as { error?: string; expiresAt?: string };
      if (!response.ok || !result.expiresAt) throw new Error(result.error ?? "결제를 확인하지 못했습니다.");
      setExpiresAt(result.expiresAt);
      setMessage("멤버십 결제가 완료되었습니다.");
    }).catch(error => {
      setMessage(error instanceof Error ? error.message : "결제 승인 결과를 확인하지 못했습니다.");
      setFailed(true);
    });
  }, []);

  return <main className={styles.paymentResult}>
    <p className={styles.eyebrow}>PAYMENT {failed ? "CHECK" : "CONFIRMATION"}</p>
    <h1>{message}</h1>
    {expiresAt && <p>멤버십 이용 기간: {new Date(expiresAt).toLocaleDateString("ko-KR")}까지</p>}
    {failed && <p>결제 금액이 청구되었는지 확인이 필요하면 고객센터로 문의해 주세요.</p>}
    <Link href="/profile">내 프로필로 이동</Link>
  </main>;
}
