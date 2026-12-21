"use client";

import { type FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "../admin.module.css";

type Promotion = { code:string;discount_percent:number;active:number;created_at:string;partner_user_id:string|null;partner_account:string|null;paid_uses:number };
type Partner = { user_id:string;account:string };

export default function PromotionManager({promotions,partners}:{promotions:Promotion[];partners:Partner[]}) {
  const router=useRouter();
  const [code,setCode]=useState("");
  const [percent,setPercent]=useState("10");
  const [partnerUserId,setPartnerUserId]=useState("");
  const [pending,setPending]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");

  async function save(method:"POST"|"PATCH",body:Record<string,unknown>) {
    setPending(true);setError("");setMessage("");
    try {
      const response=await fetch("/api/admin/promotions",{method,headers:{"content-type":"application/json","x-mymarriage-request":"1"},body:JSON.stringify(body)});
      const result=await response.json() as {ok?:boolean;error?:string};
      if(!response.ok||!result.ok)throw new Error(result.error??"프로모션을 저장하지 못했습니다.");
      if(method==="POST"){setCode("");setPercent("10");}
      setMessage(method==="POST"?"프로모션 코드를 만들었습니다.":"프로모션을 변경했습니다.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error?cause.message:"프로모션을 저장하지 못했습니다.");
    } finally {setPending(false);}
  }

  function create(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save("POST",{code,discountPercent:Number(percent),partnerUserId});
  }

  return <>
    <form className={`${styles.settingsGroup} ${styles.promotionForm}`} onSubmit={create}>
      <label className={styles.settingField}>파트너<select value={partnerUserId} onChange={event=>setPartnerUserId(event.target.value)} required disabled={pending}><option value="">파트너 선택</option>{partners.map(partner=><option key={partner.user_id} value={partner.user_id}>{partner.account}</option>)}</select></label>
      <label className={styles.settingField}>코드<input value={code} onChange={event=>setCode(event.target.value.toUpperCase())} minLength={3} maxLength={32} pattern="[A-Za-z0-9]{3,32}" placeholder="WELCOME10" required disabled={pending}/><small>영문·숫자 3~32자, 영문은 대문자로 저장</small></label>
      <label className={styles.settingField}>할인율 (%)<input type="number" min="5" max="30" step="5" value={percent} onChange={event=>setPercent(event.target.value)} required disabled={pending}/></label>
      <button className={styles.settingsSubmit} disabled={pending}>코드 만들기</button>
    </form>
    {error&&<p className={styles.settingsError} role="alert">{error}</p>}
    {message&&<p className={styles.settingsMessage} role="status">{message}</p>}
    {promotions.length?<div className={`${styles.tableWrap} ${styles.promotionTable}`}><table className={styles.table}><thead><tr><th>코드</th><th>파트너</th><th>할인율</th><th>상태</th><th>완료된 결제</th><th>등록일</th><th>관리</th></tr></thead><tbody>
      {promotions.map(promotion=><tr key={promotion.code}><td><code>{promotion.code}</code></td><td>{promotion.partner_account??"미연결 (기존 코드)"}</td><td>{promotion.partner_user_id?<select aria-label={`${promotion.code} 할인율`} value={promotion.discount_percent} disabled={pending} onChange={event=>void save("PATCH",{code:promotion.code,discountPercent:Number(event.target.value)})}>{[5,10,15,20,25,30].map(rate=><option key={rate} value={rate}>{rate}%</option>)}</select>:`${promotion.discount_percent}%`}</td><td>{promotion.partner_user_id?(promotion.active?"사용 중":"중지됨"):"새 결제 사용 불가"}</td><td>{promotion.paid_uses.toLocaleString("ko-KR")}건</td><td>{new Date(promotion.created_at).toLocaleDateString("ko-KR",{timeZone:"Asia/Seoul"})}</td><td><button className={styles.settingsSubmit} type="button" disabled={pending||(!promotion.partner_user_id&&!promotion.active)} onClick={()=>void save("PATCH",{code:promotion.code,active:!promotion.active})} aria-label={`${promotion.code} ${promotion.active?"중지":"사용"}`}>{promotion.active?"중지":"사용"}</button></td></tr>)}
    </tbody></table></div>:<div className={styles.empty}>등록된 프로모션 코드가 없습니다.</div>}
  </>;
}
