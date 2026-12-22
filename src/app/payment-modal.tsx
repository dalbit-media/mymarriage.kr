"use client";

import { loadTossPayments } from "@tosspayments/tosspayments-sdk";
import { WalletCards, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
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

type PromoQuote={code:string;discountPercent:number;discountAmount:number;amount:number};

export default function PaymentModal({open,mode,onClose,onMembershipAttempt,onBalanceAdded}:Props){
  const [selection,setSelection]=useState(mode==="membership"?"1month":"50000");
  const [complete,setComplete]=useState(false);
  const [pending,setPending]=useState(false);
  const [error,setError]=useState("");
  const [authRequired,setAuthRequired]=useState(false);
  const [promoCode,setPromoCode]=useState("");
  const [promo,setPromo]=useState<PromoQuote|null>(null);
  useEffect(()=>{
    if(!open||mode!=="membership")return;
    const controller=new AbortController();
    void fetch("/api/payments/quote",{signal:controller.signal,cache:"no-store"}).then(async response=>{
      if(!response.ok)throw new Error("소개 코드를 불러오지 못했습니다. 직접 입력해 주세요.");
      const result=await response.json() as {promoCode?:unknown};
      const code=result.promoCode;
      if(typeof code==="string")setPromoCode(current=>current||code);
    }).catch(cause=>{if(!controller.signal.aborted)setError(cause instanceof Error?cause.message:"소개 코드를 불러오지 못했습니다. 직접 입력해 주세요.");});
    return ()=>controller.abort();
  },[open,mode]);
  if(!open)return null;
  const plans=mode==="membership"?membershipPlans:balancePlans;
  const selectedMembershipPlan=mode==="membership"?membershipPlans[selection as MembershipPlan]:null;
  const selectedPrice=selectedMembershipPlan?selectedMembershipPlan.price:balancePlans[selection as keyof typeof balancePlans].price;
  const applyPromo=async()=>{
    setPending(true);
    setError("");
    setAuthRequired(false);
    setPromo(null);
    try{
      const response=await fetch("/api/payments/quote",{method:"POST",headers:{"content-type":"application/json","x-mymarriage-request":"1"},body:JSON.stringify({plan:selection,promoCode})});
      const result=await response.json() as Partial<PromoQuote>&{error?:string};
      if(response.status===401){
        setAuthRequired(true);
        setError("코드를 적용하려면 먼저 로그인하거나 회원가입해 주세요.");
        return;
      }
      if(!response.ok||typeof result.code!=="string"||typeof result.discountPercent!=="number"||typeof result.discountAmount!=="number"||typeof result.amount!=="number"){
        setError(result.error??"프로모션 코드를 확인하지 못했습니다.");
        return;
      }
      setPromo({code:result.code,discountPercent:result.discountPercent,discountAmount:result.discountAmount,amount:result.amount});
      setPromoCode(result.code);
    }catch(cause){
      setError(cause instanceof Error?cause.message:"프로모션 코드를 확인하지 못했습니다.");
    }finally{
      setPending(false);
    }
  };
  const confirm=async()=>{
    if(mode==="balance"){
      onBalanceAdded?.(selectedPrice);
      setComplete(true);
      return;
    }
    if(promoCode.trim()&&!promo){
      setError("결제 전에 프로모션 코드를 적용해 주세요.");
      return;
    }
    setPending(true);
    setError("");
    try{
      onMembershipAttempt?.(selection as MembershipPlan,promo?.amount??selectedPrice);
      const response=await fetch("/api/payments",{method:"POST",headers:{"content-type":"application/json","x-mymarriage-request":"1"},body:JSON.stringify({plan:selection,promoCode:promo?.code})});
      const result=await response.json() as {clientKey?:string;customerKey?:string;orderId?:string;amount?:number;orderName?:string;error?:string};
      if(response.status===401){
        setAuthRequired(true);
        setError("결제를 계속하려면 먼저 로그인하거나 회원가입해 주세요.");
        return;
      }
      if(!response.ok||!result.clientKey||!result.customerKey||!result.orderId||!result.amount||!result.orderName){
        if(promo&&response.status===400)setPromo(null);
        setError(result.error??"결제 주문을 준비하지 못했습니다. 다시 시도해 주세요.");
        return;
      }
      if(result.amount!==(promo?.amount??selectedPrice)){
        setPromo(null);
        setError("결제 금액이 변경되었습니다. 프로모션 코드를 다시 확인해 주세요.");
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
  const close=()=>{if(pending)return;setSelection(mode==="membership"?"1month":"50000");setComplete(false);setError("");setAuthRequired(false);setPromoCode("");setPromo(null);onClose();};
  return <div className={styles.backdrop} role="presentation" onMouseDown={close}>
    <section className={`${styles.modal} ${styles.checkout}`} role="dialog" aria-modal="true" aria-labelledby="payment-title" onMouseDown={event=>event.stopPropagation()}>
      <button className={styles.close} type="button" aria-label="닫기" disabled={pending} onClick={close}><X aria-hidden="true"/></button>
      {complete?<div className={styles.result}><span><WalletCards aria-hidden="true"/></span><p className={styles.eyebrow}>BALANCE ADDED</p><h2 id="payment-title">광고 잔액을 충전했어요</h2><p>데모 잔액 {selectedPrice.toLocaleString()}원이 반영되었습니다. 이제 카테고리 최소 입찰가 이상으로 광고를 시작할 수 있어요.</p><button className={styles.primary} type="button" onClick={close}>광고 관리로 돌아가기</button></div>:<>
        <p className={styles.eyebrow}>{mode==="membership"?"MEMBERSHIP":"AD BALANCE"}</p>
        <h2 id="payment-title">{mode==="membership"?"멤버십 선택":"광고 예산을 충전하세요"}</h2>
        <p>{mode==="membership"?"사진과 상세 정보, 관심 표현을 이용해 보세요.":"충전한 데모 잔액에서 선택한 입찰가가 차감됩니다. 실제 결제는 발생하지 않습니다."}</p>
        <div className={styles.plans}>{Object.entries(plans).map(([id,plan])=>{
          const discount="regularPrice" in plan?plan.regularPrice-plan.price:0;
          return <label key={id}><input type="radio" name="payment-plan" value={id} checked={selection===id} disabled={pending} onChange={()=>{setSelection(id);setPromo(null);setError("");}}/><span><b>{plan.label}</b><small>{discount>0?`기간 ${plan.description}`:plan.description}</small>{discount>0&&<small className={styles.planSavings}>−{discount.toLocaleString("ko-KR")}원</small>}</span><span className={styles.planPrice}>{discount>0&&"regularPrice" in plan&&<small>정가 <del>{plan.regularPrice.toLocaleString("ko-KR")}원</del></small>}<strong>{plan.price.toLocaleString("ko-KR")}원</strong></span></label>;
        })}</div>
        {selectedMembershipPlan&&<div className={styles.promotion}>
          <label htmlFor="promo-code">프로모션 코드 <small>(선택 · 기간 할인 후 적용)</small></label>
          <div className={styles.promoEntry}><input id="promo-code" value={promoCode} maxLength={32} disabled={pending} autoComplete="off" placeholder="코드 입력" onChange={event=>{setPromoCode(event.target.value.toUpperCase());setPromo(null);setError("");}}/><button type="button" disabled={pending||!promoCode.trim()} onClick={()=>void applyPromo()}>적용</button></div>
          <div className={styles.breakdown} aria-label="멤버십 가격 내역">
            <div><span>정가</span><span>{selectedMembershipPlan.regularPrice.toLocaleString("ko-KR")}원</span></div>
            <div><span>기간 할인 ({Math.round((selectedMembershipPlan.regularPrice-selectedPrice)*100/selectedMembershipPlan.regularPrice)}%)</span><span>{selectedMembershipPlan.regularPrice>selectedPrice?"−":""}{(selectedMembershipPlan.regularPrice-selectedPrice).toLocaleString("ko-KR")}원</span></div>
            <div aria-live="polite"><span>프로모션 추가 할인 {promo?`(${promo.discountPercent}%)`:"(미적용)"}</span><span>{promo?"−":""}{(promo?.discountAmount??0).toLocaleString("ko-KR")}원</span></div>
          </div>
          <div className={styles.payable}><span>결제 예정 금액</span><strong>{(promo?.amount??selectedPrice).toLocaleString("ko-KR")}원</strong></div>
        </div>}
        <button className={styles.primary} type="button" disabled={pending} onClick={()=>void confirm()}>{pending?"결제창 준비 중...":mode==="membership"?"토스페이먼츠 결제하기":"데모 잔액 충전"}</button>
        {error&&<p className={styles.error} role="alert">{error}</p>}
        {authRequired&&<Link className={styles.primary} href={`/signup?next=${encodeURIComponent(typeof window==="undefined"?"/profile":`${window.location.pathname}${window.location.search}${window.location.hash}`)}&intent=membership`}>로그인·회원가입 후 계속하기</Link>}
        <small className={styles.note}>{mode==="membership"?"1회 결제 · 자동 갱신 없음":"현재 데모 서비스이며 실제 결제는 발생하지 않습니다."}</small>
      </>}
    </section>
  </div>;
}