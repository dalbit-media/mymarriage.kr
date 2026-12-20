"use client";

import { loadTossPayments } from "@tosspayments/tosspayments-sdk";
import { WalletCards, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { membershipPlans, type MembershipPlan } from "../lib/payment-plans";
import styles from "./payment-modal.module.css";

const balancePlans={
  "50000":{label:"5만원",description:"광고 테스트 시작",price:50000},
  "100000":{label:"10만원",description:"가장 많이 충전해요",price:100000},
  "300000":{label:"30만원",description:"여러 캠페인 운영",price:300000},
} as const;

export type { MembershipPlan } from "../lib/payment-plans";

type Props={
  open:boolean;
  mode:"membership"|"balance";
  onClose:()=>void;
  onMembershipAttempt?:(plan:MembershipPlan,price:number)=>void;
  onBalanceAdded?:(amount:number)=>void;
};

export default function PaymentModal({open,mode,onClose,onMembershipAttempt,onBalanceAdded}:Props){
  const [selection,setSelection]=useState(mode==="membership"?"1month":"50000");
  const [complete,setComplete]=useState(false);
  const [pending,setPending]=useState(false);
  const [error,setError]=useState("");
  const [authRequired,setAuthRequired]=useState(false);
  if(!open)return null;
  const plans=mode==="membership"?membershipPlans:balancePlans;
  const selectedPrice=mode==="membership"?membershipPlans[selection as MembershipPlan].price:balancePlans[selection as keyof typeof balancePlans].price;
  const confirm=async()=>{
    if(mode==="balance"){
      onBalanceAdded?.(selectedPrice);
      setComplete(true);
      return;
    }
    setPending(true);
    setError("");
    try{
      onMembershipAttempt?.(selection as MembershipPlan,selectedPrice);
      const response=await fetch("/api/payments",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({plan:selection})});
      const result=await response.json() as {clientKey?:string;customerKey?:string;orderId?:string;amount?:number;orderName?:string;error?:string};
      if(response.status===401){
        setAuthRequired(true);
        setError("결제를 계속하려면 먼저 로그인하거나 회원가입해 주세요.");
        return;
      }
      if(!response.ok||!result.clientKey||!result.customerKey||!result.orderId||!result.amount||!result.orderName){
        setError(result.error??"결제 주문을 준비하지 못했습니다. 다시 시도해 주세요.");
        return;
      }
      const tossPayments=await loadTossPayments(result.clientKey);
      const payment=tossPayments.payment({customerKey:result.customerKey});
      await payment.requestPayment({
        method:"CARD",
        amount:{currency:"KRW",value:result.amount},
        orderId:result.orderId,
        orderName:result.orderName,
        successUrl:`${window.location.origin}/payments/success`,
        failUrl:`${window.location.origin}/payments/fail`,
      });
    }catch(cause){
      setError(cause instanceof Error?cause.message:"결제창을 열지 못했습니다. 잠시 후 다시 시도해 주세요.");
    }finally{
      setPending(false);
    }
  };
  const close=()=>{if(pending)return;setSelection(mode==="membership"?"1month":"50000");setComplete(false);setError("");setAuthRequired(false);onClose();};
  return <div className={styles.backdrop} role="presentation" onMouseDown={close}>
    <section className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="payment-title" onMouseDown={event=>event.stopPropagation()}>
      <button className={styles.close} type="button" aria-label="닫기" disabled={pending} onClick={close}><X aria-hidden="true"/></button>
      {complete?<div className={styles.result}><span><WalletCards aria-hidden="true"/></span><p className={styles.eyebrow}>BALANCE ADDED</p><h2 id="payment-title">광고 잔액을 충전했어요</h2><p>데모 잔액 {selectedPrice.toLocaleString()}원이 반영되었습니다. 이제 카테고리 최소 입찰가 이상으로 광고를 시작할 수 있어요.</p><button className={styles.primary} type="button" onClick={close}>광고 관리로 돌아가기</button></div>:<>
        <p className={styles.eyebrow}>{mode==="membership"?"MEMBERSHIP":"AD BALANCE"}</p>
        <h2 id="payment-title">{mode==="membership"?"좋은 인연을 천천히 살펴보세요":"광고 예산을 충전하세요"}</h2>
        <p>{mode==="membership"?"사진과 상세 정보, 관심 표현을 멤버십으로 이용하세요.":"충전한 데모 잔액에서 선택한 입찰가가 차감됩니다. 실제 결제는 발생하지 않습니다."}</p>
        <div className={styles.plans}>{Object.entries(plans).map(([id,plan])=><label key={id}><input type="radio" name="payment-plan" value={id} checked={selection===id} disabled={pending} onChange={()=>setSelection(id)}/><span><b>{plan.label}</b><small>{plan.description}</small></span><strong>{plan.price.toLocaleString()}원</strong></label>)}</div>
        <button className={styles.primary} type="button" disabled={pending} onClick={()=>void confirm()}>{pending?"결제창 준비 중...":mode==="membership"?"토스페이먼츠 결제하기":"데모 잔액 충전"}</button>
        {error&&<p className={styles.error} role="alert">{error}</p>}
        {authRequired&&<Link className={styles.primary} href={`/signup?next=${encodeURIComponent(typeof window==="undefined"?"/profile":window.location.pathname)}`}>로그인·회원가입 후 계속하기</Link>}
        <small className={styles.note}>{mode==="membership"?"1회 결제 · 자동 갱신 없음":"현재 데모 서비스이며 실제 결제는 발생하지 않습니다."}</small>
      </>}
    </section>
  </div>;
}