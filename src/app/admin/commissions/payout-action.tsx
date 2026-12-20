"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "../admin.module.css";

export default function PayoutAction({partnerUserId,amount}:{partnerUserId:string;amount:number}) {
  const router=useRouter();
  const [reference,setReference]=useState("");
  const [pending,setPending]=useState(false);
  const [error,setError]=useState("");

  async function pay() {
    if(!window.confirm(`실제 송금이 완료되었습니까? ${amount.toLocaleString("ko-KR")}원을 지급 이력으로 기록합니다.`))return;
    setPending(true);
    setError("");
    try {
      const response=await fetch("/api/admin/commissions/payout",{
        method:"POST",
        headers:{"content-type":"application/json"},
        body:JSON.stringify({partnerUserId,reference}),
      });
      const result=await response.json() as {error?:string};
      if(!response.ok)throw new Error(result.error??"정산 기록을 저장하지 못했습니다.");
      setReference("");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error?cause.message:"정산 기록을 저장하지 못했습니다.");
    } finally {
      setPending(false);
    }
  }

  return <div className={styles.payoutAction}>
    <input value={reference} maxLength={120} placeholder="송금 메모 또는 거래 ID" onChange={event=>setReference(event.target.value)}/>
    <button type="button" disabled={pending||amount<1} onClick={()=>void pay()}>{pending?"기록 중...":"지급 기록"}</button>
    {error&&<small role="alert">{error}</small>}
  </div>;
}
