"use client";

import { type FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "../admin.module.css";

type Promotion = { code:string;discount_percent:number;active:number;created_at:string;paid_uses:number };

export default function PromotionManager({promotions}:{promotions:Promotion[]}) {
  const router=useRouter();
  const [code,setCode]=useState("");
  const [percent,setPercent]=useState("10");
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
      setMessage(method==="POST"?"프로모션 코드를 만들었습니다.":"프로모션 상태를 변경했습니다.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error?cause.message:"프로모션을 저장하지 못했습니다.");
    } finally {setPending(false);}
  }

  function create(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save("POST",{code,discountPercent:Number(percent)});
  }

  return <>
    <form className={`${styles.settingsGroup} ${styles.promotionForm}`} onSubmit={create}>
      <label className={styles.settingField}>코드<input value={code} onChange={event=>setCode(event.target.value)} minLength={3} maxLength={32} pattern="[A-Za-z0-9](?:[A-Za-z0-9_]|-){2,31}" placeholder="WELCOME10" required disabled={pending}/><small>영문·숫자·-·_ 3~32자, 대소문자 구분 없음</small></label>
      <label className={styles.settingField}>할인율 (%)<input type="number" min="1" max="99" step="1" value={percent} onChange={event=>setPercent(event.target.value)} required disabled={pending}/></label>
      <button className={styles.settingsSubmit} disabled={pending}>코드 만들기</button>
    </form>
    {error&&<p className={styles.settingsError} role="alert">{error}</p>}
    {message&&<p className={styles.settingsMessage} role="status">{message}</p>}
    {promotions.length?<div className={`${styles.tableWrap} ${styles.promotionTable}`}><table className={styles.table}><thead><tr><th>코드</th><th>할인율</th><th>상태</th><th>완료된 결제</th><th>등록일</th><th>관리</th></tr></thead><tbody>
      {promotions.map(promotion=><tr key={promotion.code}><td><code>{promotion.code}</code></td><td>{promotion.discount_percent}%</td><td>{promotion.active?"사용 중":"중지됨"}</td><td>{promotion.paid_uses.toLocaleString("ko-KR")}건</td><td>{new Date(promotion.created_at).toLocaleDateString("ko-KR",{timeZone:"Asia/Seoul"})}</td><td><button className={styles.settingsSubmit} type="button" disabled={pending} onClick={()=>void save("PATCH",{code:promotion.code,active:!promotion.active})} aria-label={`${promotion.code} ${promotion.active?"중지":"사용"}`}>{promotion.active?"중지":"사용"}</button></td></tr>)}
    </tbody></table></div>:<div className={styles.empty}>등록된 프로모션 코드가 없습니다.</div>}
  </>;
}
