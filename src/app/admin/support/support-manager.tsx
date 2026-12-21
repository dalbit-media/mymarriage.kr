"use client";

import { type FormEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "../admin.module.css";

type Knowledge = {id:string;question:string;keywords:string;answer:string;active:number;created_at:string};
type Feedback = {id:string;question:string;answer:string;created_at:string};
type Candidate = {question:string;count:number};
type Conversation = {id:number;question:string;answer:string;source:string;created_at:string;rating:number|null};

export default function SupportManager({knowledge,feedback,candidates,conversations}:{knowledge:Knowledge[];feedback:Feedback[];candidates:Candidate[];conversations:Conversation[]}) {
  const router = useRouter();
  const [question,setQuestion] = useState("");
  const [keywords,setKeywords] = useState("");
  const [answer,setAnswer] = useState("");
  const [pending,setPending] = useState(false);
  const [error,setError] = useState("");
  const [message,setMessage] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  async function send(method:"POST"|"PATCH"|"DELETE",body:Record<string,unknown>) {
    setPending(true);setError("");setMessage("");
    try {
      const response = await fetch("/api/admin/support",{method,headers:{"content-type":"application/json","x-mymarriage-request":"1"},body:JSON.stringify(body)});
      const result = await response.json() as {ok?:boolean;error?:string};
      if (!response.ok || !result.ok) throw new Error(result.error??"고객지원 정보를 저장하지 못했습니다.");
      if (method === "POST") {setQuestion("");setKeywords("");setAnswer("");}
      setMessage("변경 사항을 저장했습니다.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error?cause.message:"고객지원 정보를 저장하지 못했습니다.");
    } finally {setPending(false);}
  }

  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send("POST",{question,keywords,answer});
  }

  return <div className={styles.supportAdmin}>
    <section className={styles.settingsGroup}>
      <h2>지난주 답변 개선 검토</h2>
      <p className={styles.deploymentNote}>추가 안내나 오류가 발생한 질문을 빈도순으로 표시합니다. 자동으로 공개되지 않으며, 개인정보 제거와 사실 확인 후 답변을 등록해 주세요.</p>
      {candidates.length?candidates.map(item=><article className={styles.supportAdminItem} key={item.question}><strong>{item.question}</strong><small>{item.count}회</small><div><button type="button" onClick={()=>{setQuestion(item.question);setKeywords("");setAnswer("");formRef.current?.scrollIntoView({behavior:"smooth",block:"start"});}}>답변 작성</button></div></article>):<p className={styles.deploymentNote}>지난주 검토할 질문이 없습니다.</p>}
    </section>
    <form ref={formRef} className={styles.settingsGroup} onSubmit={submit}>
      <h2>검토된 답변 등록</h2>
      <label className={styles.settingField}>질문<input value={question} onChange={event=>setQuestion(event.target.value)} maxLength={200} required disabled={pending}/></label>
      <label className={styles.settingField}>일치 키워드<input value={keywords} onChange={event=>setKeywords(event.target.value)} maxLength={200} required disabled={pending}/><small>쉼표로 구분합니다. 질문에 모든 키워드가 포함되거나 질문이 정확히 일치하면 이 답변을 표시합니다.</small></label>
      <label className={styles.settingField}>공개 답변<textarea value={answer} onChange={event=>setAnswer(event.target.value)} maxLength={2000} rows={4} required disabled={pending}/></label>
      <button className={styles.settingsSubmit} disabled={pending}>검토 후 등록</button>
    </form>
    {error&&<p className={styles.settingsError} role="alert">{error}</p>}
    {message&&<p className={styles.settingsMessage} role="status">{message}</p>}
    <section className={styles.settingsGroup}>
      <h2>등록된 답변</h2>
      {knowledge.length?knowledge.map(item=><article className={styles.supportAdminItem} key={item.id}>
        <strong>{item.question}</strong><small>키워드: {item.keywords} · {item.active?"사용 중":"중지됨"}</small><p>{item.answer}</p>
        <div><button type="button" disabled={pending} onClick={()=>void send("PATCH",{id:item.id,active:!item.active})}>{item.active?"중지":"사용"}</button><button type="button" disabled={pending} onClick={()=>void send("DELETE",{id:item.id,kind:"knowledge"})}>삭제</button></div>
      </article>):<p className={styles.deploymentNote}>직접 등록한 답변이 없습니다. 기본 안내는 계속 제공됩니다.</p>}
    </section>
    <section className={styles.settingsGroup}>
      <h2>동의받은 대화 검토</h2>
      {feedback.length?feedback.map(item=><article className={styles.supportAdminItem} key={item.id}>
        <strong>{item.question}</strong><p>{item.answer}</p><small>{new Date(item.created_at).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})}</small>
        <div><button type="button" onClick={()=>{setQuestion(item.question);setAnswer(item.answer);setKeywords("");window.scrollTo({top:0,behavior:"smooth"});}}>답변 초안으로 가져오기</button><button type="button" disabled={pending} onClick={()=>void send("DELETE",{id:item.id,kind:"feedback"})}>삭제</button></div>
      </article>):<p className={styles.deploymentNote}>제공받은 대화가 없습니다.</p>}
    </section>
    <section className={styles.settingsGroup}>
      <h2>최근 상담 대화</h2>
      <p className={styles.deploymentNote}>새 저장 동의 이후의 최근 100개 질문과 답변입니다. 개인 정보가 포함될 수 있으므로 공개 답변에 그대로 복사하지 마세요.</p>
      {conversations.length?conversations.map(item=><article className={styles.supportAdminItem} key={item.id}><strong>{item.question}</strong><p>{item.answer}</p><small>{item.source} · {item.rating===null?"미평가":`${item.rating}점`} · {new Date(item.created_at).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})}</small></article>):<p className={styles.deploymentNote}>새로 동의받은 대화가 없습니다.</p>}
    </section>
  </div>;
}
