"use client";

import { MessageCircle, Sparkles, X } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState, useSyncExternalStore } from "react";
import PaymentModal from "./payment-modal";
import styles from "./support-widget.module.css";

type Message = {role:"user"|"assistant";text:string;source?:"script"|"ai"|"human"};
const storageKey = "na-ui-gyeol-support-history";
const storageEvent = "na-ui-gyeol-support-updated";
const unavailable = "!unavailable";
const subscribe = (notify:()=>void) => {
  window.addEventListener("storage",notify);
  window.addEventListener(storageEvent,notify);
  return ()=>{window.removeEventListener("storage",notify);window.removeEventListener(storageEvent,notify);};
};
const snapshot = () => {
  try {return localStorage.getItem(storageKey)??"[]";} catch {return unavailable;}
};
const serverSnapshot = () => "[]";

function readMessages(value:string):{messages:Message[];invalid:boolean} {
  if (value === unavailable) return {messages:[],invalid:false};
  try {
    const parsed:unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return {messages:[],invalid:true};
    const messages = parsed.filter((item):item is Message=>Boolean(item && typeof item === "object" &&
      (item.role === "user" || item.role === "assistant") && typeof item.text === "string" && item.text.length <= 2000));
    return {messages:messages.slice(-40),invalid:messages.length!==parsed.length};
  } catch {return {messages:[],invalid:true};}
}

export default function SupportWidget({enabled,supportUrl}:{enabled:boolean;supportUrl:string}) {
  const saved = useSyncExternalStore(subscribe,snapshot,serverSnapshot);
  const [temporary,setTemporary] = useState<Message[]|null>(null);
  const [open,setOpen] = useState(false);
  const [input,setInput] = useState("");
  const [pending,setPending] = useState(false);
  const [error,setError] = useState("");
  const [storageError,setStorageError] = useState("");
  const [limited,setLimited] = useState(false);
  const [paymentOpen,setPaymentOpen] = useState(false);
  const [consent,setConsent] = useState(false);
  const [feedbackMessage,setFeedbackMessage] = useState("");
  const [feedbackPending,setFeedbackPending] = useState(false);
  const messagesEnd = useRef<HTMLDivElement>(null);
  const stored = readMessages(saved);
  const messages = temporary??stored.messages;
  const lastAssistant = messages.at(-1)?.role==="assistant" ? messages.length-1 : -1;
  const lastQuestion = lastAssistant > 0 && messages[lastAssistant-1]?.role==="user" ? messages[lastAssistant-1] : null;
  const lastAnswer = lastAssistant >= 0 ? messages[lastAssistant] : null;

  useEffect(()=>{
    if (open) messagesEnd.current?.scrollIntoView({block:"nearest"});
  },[open,messages.length,pending]);

  if (!enabled) return null;

  function save(next:Message[]) {
    const limitedMessages = next.slice(-40);
    try {
      localStorage.setItem(storageKey,JSON.stringify(limitedMessages));
      window.dispatchEvent(new Event(storageEvent));
      setTemporary(null);
      setStorageError("");
    } catch {
      setTemporary(limitedMessages);
      setStorageError("이 브라우저에 대화를 저장할 수 없어 현재 화면에서만 유지됩니다.");
    }
  }

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = input.trim();
    if (!text || pending) return;
    const next:Message[] = [...messages,{role:"user",text}];
    save(next);setInput("");setPending(true);setError("");setLimited(false);setFeedbackMessage("");setConsent(false);
    try {
      const response = await fetch("/api/support/chat",{method:"POST",headers:{"content-type":"application/json","x-mymarriage-request":"1"},body:JSON.stringify({message:text})});
      const result = await response.json() as {answer?:unknown;source?:unknown;error?:string;subscriptionRequired?:boolean};
      if (!response.ok || typeof result.answer !== "string" ||
          (result.source !== "script" && result.source !== "ai" && result.source !== "human")) {
        setLimited(result.subscriptionRequired===true);
        setError(result.error??"답변을 불러오지 못했습니다. 다시 시도해 주세요.");
        return;
      }
      save([...next,{role:"assistant",text:result.answer,source:result.source}]);
    } catch (cause) {
      setError(cause instanceof Error?cause.message:"답변을 불러오지 못했습니다. 다시 시도해 주세요.");
    } finally {setPending(false);}
  }

  async function shareFeedback() {
    if (!consent || !lastQuestion || !lastAnswer) return;
    setFeedbackPending(true);setFeedbackMessage("");
    try {
      const response = await fetch("/api/support/feedback",{method:"POST",headers:{"content-type":"application/json","x-mymarriage-request":"1"},body:JSON.stringify({question:lastQuestion.text,answer:lastAnswer.text,consent:true})});
      const result = await response.json() as {ok?:boolean;error?:string};
      if (!response.ok || !result.ok) throw new Error(result.error??"대화를 제공하지 못했습니다.");
      setFeedbackMessage("운영팀에 제공했습니다.");setConsent(false);
    } catch (cause) {
      setFeedbackMessage(cause instanceof Error?cause.message:"대화를 제공하지 못했습니다.");
    } finally {setFeedbackPending(false);}
  }

  function clearHistory() {
    try {
      localStorage.removeItem(storageKey);
      window.dispatchEvent(new Event(storageEvent));
      setTemporary(null);setStorageError("");
    } catch {
      setTemporary([]);setStorageError("저장된 대화를 지우지 못했습니다. 브라우저 저장소를 확인해 주세요.");
    }
    setError("");setLimited(false);setFeedbackMessage("");setConsent(false);
  }

  return <>
    <button className={styles.toggle} type="button" aria-label={open?"고객지원 닫기":"고객지원 열기"} aria-expanded={open} aria-controls="support-panel" onClick={()=>setOpen(!open)}>{open?<X size={21}/>:<><MessageCircle size={23}/><Sparkles className={styles.sparkle} size={12}/></>}</button>
    {open&&<section className={styles.panel} id="support-panel" aria-label="고객지원 채팅">
      <header className={styles.header}><div><strong>무엇이 궁금하세요?</strong><small>나의결혼 고객지원</small></div><button type="button" onClick={()=>setOpen(false)} aria-label="고객지원 닫기"><X size={18}/></button></header>
      <p className={styles.notice}>대화는 이 브라우저에 저장되며 로그아웃해도 남습니다. 외부 AI에는 질문 원문 없이 주제와 공개 안내만 전달될 수 있습니다. 개인정보와 결제정보는 입력하지 마세요.</p>
      <div className={styles.messages} role="log" aria-live="polite">
        {!messages.length&&<div className={styles.welcome}><p>안녕하세요. 서비스 이용에 대해 물어보세요.</p><div><button type="button" onClick={()=>setInput("멤버십 가격이 얼마인가요?")}>멤버십 가격</button><button type="button" onClick={()=>setInput("파트너 커미션은 얼마인가요?")}>파트너 커미션</button></div></div>}
        {messages.map((message,index)=><div key={index} className={message.role==="user"?styles.userMessage:styles.botMessage}><p>{message.text}</p>{message.source==="ai"&&<small>AI 일반 안내 · 정확한 내용은 고객센터에서 확인하세요</small>}</div>)}
        {pending&&<p className={styles.thinking}>답변을 확인하고 있어요…</p>}
        <div ref={messagesEnd} aria-hidden="true"/>
      </div>
      {storageError&&<p className={styles.error} role="alert">{storageError}</p>}
      {saved===unavailable&&!storageError&&<p className={styles.error}>이 브라우저에서는 대화 저장을 사용할 수 없습니다.</p>}
      {stored.invalid&&<p className={styles.error}>저장된 일부 대화를 읽을 수 없습니다. 대화 지우기를 눌러 초기화해 주세요.</p>}
      {error&&<p className={styles.error} role="alert">{error}</p>}
      {limited&&<button className={styles.upgrade} type="button" onClick={()=>{setOpen(false);setPaymentOpen(true);}}>멤버십 알아보기</button>}
      <form className={styles.composer} onSubmit={submit}><label className={styles.srOnly} htmlFor="support-question">고객지원 질문</label><input id="support-question" value={input} onChange={event=>setInput(event.target.value)} placeholder="질문을 입력하세요" maxLength={500} disabled={pending}/><button type="submit" disabled={pending||!input.trim()}>보내기</button></form>
      <div className={styles.footer}><button type="button" onClick={clearHistory} disabled={pending}>대화 지우기</button>{supportUrl?<a href={supportUrl} target="_blank" rel="noopener noreferrer">고객센터 ↗</a>:<span>고객센터 링크 준비 중</span>}</div>
      {lastQuestion&&lastAnswer&&<details className={styles.feedback}><summary>답변 개선에 참여하기</summary><p>최근 질문과 답변을 회원 계정 또는 기기 기준으로 운영팀에 제공합니다. 개인정보를 빼고 제공해 주세요. 제공된 내용은 30일 후 지원 요청 또는 운영팀 접속 시 삭제되며, 검토 후 공개 답변에 활용될 수 있습니다.</p><label><input type="checkbox" checked={consent} onChange={event=>setConsent(event.target.checked)}/>내용 제공과 보관에 동의합니다</label><button type="button" disabled={!consent||feedbackPending} onClick={()=>void shareFeedback()}>최근 대화 제공</button>{feedbackMessage&&<small role="status">{feedbackMessage}</small>}</details>}
      <small className={styles.limitNote}>무료 이용은 하루 질문 수가 제한됩니다. 결제·계정 관련 문의는 고객센터를 이용하세요.</small>
    </section>}
    <PaymentModal open={paymentOpen} mode="membership" onClose={()=>setPaymentOpen(false)}/>
  </>;
}
