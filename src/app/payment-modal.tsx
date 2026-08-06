"use client";

import { MessageCircle, WalletCards, Wrench, X } from "lucide-react";
import { useState } from "react";
import styles from "./payment-modal.module.css";

const membershipPlans={
  "1month":{label:"1개월",description:"가볍게 시작하기",price:49000},
  "3months":{label:"3개월",description:"가장 많이 선택해요",price:129000},
} as const;
const balancePlans={
  "50000":{label:"5만원",description:"광고 테스트 시작",price:50000},
  "100000":{label:"10만원",description:"가장 많이 충전해요",price:100000},
  "300000":{label:"30만원",description:"여러 캠페인 운영",price:300000},
} as const;

export type MembershipPlan=keyof typeof membershipPlans;

type Props={
  open:boolean;
  mode:"membership"|"balance";
  onClose:()=>void;
  onMembershipAttempt?:(plan:MembershipPlan,price:number)=>void;
  onBalanceAdded?:(amount:number)=>void;
};

const kakaoChannelUrl=process.env.NEXT_PUBLIC_KAKAO_CHANNEL_URL?.trim()||"https://pf.kakao.com/_YOUR_CHANNEL_ID";

export default function PaymentModal({open,mode,onClose,onMembershipAttempt,onBalanceAdded}:Props){
  const [selection,setSelection]=useState(mode==="membership"?"1month":"50000");
  const [complete,setComplete]=useState(false);
  if(!open)return null;
  const plans=mode==="membership"?membershipPlans:balancePlans;
  const selectedPrice=mode==="membership"?membershipPlans[selection as MembershipPlan].price:balancePlans[selection as keyof typeof balancePlans].price;
  const confirm=()=>{
    if(mode==="membership")onMembershipAttempt?.(selection as MembershipPlan,selectedPrice);
    else onBalanceAdded?.(selectedPrice);
    setComplete(true);
  };
  const close=()=>{setSelection(mode==="membership"?"1month":"50000");setComplete(false);onClose();};
  return <div className={styles.backdrop} role="presentation" onMouseDown={close}>
    <section className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="payment-title" onMouseDown={event=>event.stopPropagation()}>
      <button className={styles.close} type="button" aria-label="닫기" onClick={close}><X aria-hidden="true"/></button>
      {complete?(mode==="membership"?<div className={styles.result}><span><Wrench aria-hidden="true"/></span><p className={styles.eyebrow}>PAYMENT MAINTENANCE</p><h2 id="payment-title">결제 시스템을 점검하고 있어요</h2><p>선택하신 멤버십 관심 정보는 안전하게 기록되었습니다. 결제가 다시 열리면 가입하신 계정으로 안내해 드릴게요.</p><a className={styles.kakao} href={kakaoChannelUrl} target="_blank" rel="noreferrer"><MessageCircle aria-hidden="true"/>카카오 채널 추가하고 혜택받기</a></div>:<div className={styles.result}><span><WalletCards aria-hidden="true"/></span><p className={styles.eyebrow}>BALANCE ADDED</p><h2 id="payment-title">광고 잔액을 충전했어요</h2><p>데모 잔액 {selectedPrice.toLocaleString()}원이 반영되었습니다. 이제 카테고리 최소 입찰가 이상으로 광고를 시작할 수 있어요.</p><button className={styles.primary} type="button" onClick={close}>광고 관리로 돌아가기</button></div>):<>
        <p className={styles.eyebrow}>{mode==="membership"?"MEMBERSHIP":"AD BALANCE"}</p>
        <h2 id="payment-title">{mode==="membership"?"좋은 인연을 천천히 살펴보세요":"광고 예산을 충전하세요"}</h2>
        <p>{mode==="membership"?"전체 사진과 상세 프로필 열람, 관심 표현 기능이 포함됩니다.":"충전한 데모 잔액에서 선택한 입찰가가 차감됩니다. 실제 결제는 발생하지 않습니다."}</p>
        <div className={styles.plans}>{Object.entries(plans).map(([id,plan])=><label key={id}><input type="radio" name="payment-plan" value={id} checked={selection===id} onChange={()=>setSelection(id)}/><span><b>{plan.label}</b><small>{plan.description}</small></span><strong>{plan.price.toLocaleString()}원</strong></label>)}</div>
        <button className={styles.primary} type="button" onClick={confirm}>{mode==="membership"?"결제하기":"데모 잔액 충전"}</button>
        <small className={styles.note}>현재 데모 서비스이며 실제 결제는 발생하지 않습니다.</small>
      </>}
    </section>
  </div>;
}