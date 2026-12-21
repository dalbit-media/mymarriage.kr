"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import styles from "../../payment-modal.module.css";

export default function PaymentFailPage() {
  const [supportUrl,setSupportUrl]=useState("");
  useEffect(() => {
    const orderId = new URLSearchParams(window.location.search).get("orderId");
    if (orderId) {
      void fetch("/api/payments/fail", {
        method: "POST",
        headers: { "content-type": "application/json", "x-mymarriage-request": "1" },
        body: JSON.stringify({ orderId }),
      }).then(response => {
        if (!response.ok) console.error("Could not mark the Toss payment order as failed", { status: response.status });
      }).catch(error => console.error("Could not mark the Toss payment order as failed", error));
    }
    void fetch("/api/public-config",{cache:"no-store"}).then(async response=>{
      if(!response.ok)throw new Error(`Public configuration request failed: ${response.status}`);
      const config=await response.json() as {kakaoChannelUrl?:string};
      setSupportUrl(config.kakaoChannelUrl??"");
    }).catch(error=>console.error("Could not load payment support configuration",error));
  }, []);

  const errorMessage = typeof window === "undefined"
    ? "결제가 완료되지 않았습니다."
    : new URLSearchParams(window.location.search).get("message") ?? "결제가 완료되지 않았습니다.";

  return <main className={styles.paymentResult}>
    <p className={styles.eyebrow}>PAYMENT NOT COMPLETED</p>
    <h1>결제를 완료하지 못했어요</h1>
    <p>{errorMessage}</p>
    <Link href="/profile">다시 시도하기</Link>
    {supportUrl&&<a href={supportUrl} target="_blank" rel="noreferrer">카카오 채널로 문의하기</a>}
  </main>;
}
