"use client";

import { Sparkles, X } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState, useSyncExternalStore } from "react";
import PaymentModal from "./payment-modal";
import styles from "./support-widget.module.css";

type Message = {role:"user"|"assistant";text:string;source?:"script"|"ai"|"human"};
const storageKey = "na-ui-gyeol-support-history";
const consentKey = "na-ui-gyeol-support-consent-v1";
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
const consentSnapshot = () => {
  try {return localStorage.getItem(consentKey)==="accepted"?"accepted":"unaccepted";} catch {return unavailable;}
};
const serverConsentSnapshot = () => "unaccepted";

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

function NagyeolAvatar({className=""}:{className?:string}) {
  return <svg className={`${styles.avatar} ${className}`} viewBox="0 0 64 64" aria-hidden="true">
    <circle cx="32" cy="32" r="32" fill="#e7ddd0"/>
    <path d="M8 64c2-13 12-19 24-19s22 6 24 19" fill="#526d62"/>
    <path d="M21 27c0-10 5-16 11-16s11 6 11 16v8c0 9-5 15-11 15s-11-6-11-15z" fill="#e7bfa6"/>
    <path d="M20 30c-2-12 3-21 12-21s14 8 12 21c-1-2-2-5-3-7-5 1-10-1-13-4-1 5-4 8-8 11z" fill="#3c4440"/>
    <path d="M18 29c0-12 6-21 14-21s14 9 14 21" fill="none" stroke="#718b7c" strokeWidth="4" strokeLinecap="round"/>
    <rect x="15" y="27" width="7" height="13" rx="3.5" fill="#405c50"/>
    <rect x="42" y="27" width="7" height="13" rx="3.5" fill="#405c50"/>
    <path d="M46 39c0 6-4 9-9 9" fill="none" stroke="#405c50" strokeWidth="2" strokeLinecap="round"/>
    <circle cx="36" cy="48" r="2" fill="#405c50"/>
    <circle cx="27.5" cy="32" r="1" fill="#3c4440"/><circle cx="36.5" cy="32" r="1" fill="#3c4440"/>
    <path d="M29 39c2 2 4 2 6 0" fill="none" stroke="#a5655a" strokeWidth="1.5" strokeLinecap="round"/>
  </svg>;
}

export default function SupportWidget({enabled,supportUrl}:{enabled:boolean;supportUrl:string}) {
  const saved = useSyncExternalStore(subscribe,snapshot,serverSnapshot);
  const savedConsent = useSyncExternalStore(subscribe,consentSnapshot,serverConsentSnapshot);
  const [temporary,setTemporary] = useState<Message[]|null>(null);
  const [temporaryConsent,setTemporaryConsent] = useState<boolean|null>(null);
  const [open,setOpen] = useState(false);
  const [input,setInput] = useState("");
  const [pending,setPending] = useState(false);
  const [error,setError] = useState("");
  const [storageError,setStorageError] = useState("");
  const [limited,setLimited] = useState(false);
  const [paymentOpen,setPaymentOpen] = useState(false);
  const [feedbackConsent,setFeedbackConsent] = useState(false);
  const [consentError,setConsentError] = useState("");
  const [feedbackMessage,setFeedbackMessage] = useState("");
  const [feedbackPending,setFeedbackPending] = useState(false);
  const messagesEnd = useRef<HTMLDivElement>(null);
  const chatRequest = useRef<AbortController|null>(null);
  const chatConsented = temporaryConsent??(savedConsent==="accepted");
  const stored = readMessages(saved);
  const messages = temporary??stored.messages;
  const lastAssistant = messages.at(-1)?.role==="assistant" ? messages.length-1 : -1;
  const lastQuestion = lastAssistant > 0 && messages[lastAssistant-1]?.role==="user" ? messages[lastAssistant-1] : null;
  const lastAnswer = lastAssistant >= 0 ? messages[lastAssistant] : null;

  useEffect(()=>{
    if (open) messagesEnd.current?.scrollIntoView({block:"nearest"});
  },[open,messages.length,pending]);

  useEffect(()=>{
    if (!chatConsented) chatRequest.current?.abort();
  },[chatConsented]);

  useEffect(()=>()=>{chatRequest.current?.abort();},[]);

  if (!enabled) return null;

  function startChat() {
    try {
      localStorage.setItem(consentKey,"accepted");
      if (localStorage.getItem(consentKey)!=="accepted") throw new Error("Chat consent was not persisted");
      window.dispatchEvent(new Event(storageEvent));
      setTemporaryConsent(null);setConsentError("");
    } catch (cause) {
      console.error("Could not save chat consent",cause);
      setTemporaryConsent(true);
      setConsentError("동의를 브라우저에 저장할 수 없어 현재 화면에서만 유효합니다.");
    }
  }

  function withdrawConsent() {
    chatRequest.current?.abort();
    try {
      localStorage.removeItem(consentKey);
      window.dispatchEvent(new Event(storageEvent));
      setTemporaryConsent(null);setConsentError("");
    } catch (cause) {
      console.error("Could not remove chat consent",cause);
      setTemporaryConsent(false);
      setConsentError("저장된 동의를 철회하지 못했습니다. 브라우저 저장소를 직접 삭제해 주세요.");
    }
    setInput("");setError("");setLimited(false);setFeedbackConsent(false);setFeedbackMessage("");
  }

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
    if (!chatConsented || !text || pending) return;
    const next:Message[] = [...messages,{role:"user",text}];
    const controller = new AbortController();
    chatRequest.current=controller;
    save(next);setInput("");setPending(true);setError("");setLimited(false);setFeedbackMessage("");setFeedbackConsent(false);
    try {
      const response = await fetch("/api/support/chat",{method:"POST",headers:{"content-type":"application/json","x-mymarriage-request":"1"},body:JSON.stringify({message:text,consent:true}),signal:controller.signal});
      const result = await response.json() as {answer?:unknown;source?:unknown;error?:string;subscriptionRequired?:boolean};
      if (controller.signal.aborted) return;
      if (!response.ok || typeof result.answer !== "string" ||
          (result.source !== "script" && result.source !== "ai" && result.source !== "human")) {
        setLimited(result.subscriptionRequired===true);
        setError(result.error??"답변을 불러오지 못했습니다. 다시 시도해 주세요.");
        return;
      }
      save([...next,{role:"assistant",text:result.answer,source:result.source}]);
    } catch (cause) {
      if (controller.signal.aborted) return;
      setError(cause instanceof Error?cause.message:"답변을 불러오지 못했습니다. 다시 시도해 주세요.");
    } finally {if(chatRequest.current===controller)chatRequest.current=null;setPending(false);}
  }

  async function shareFeedback() {
    if (!feedbackConsent || !lastQuestion || !lastAnswer) return;
    setFeedbackPending(true);setFeedbackMessage("");
    try {
      const response = await fetch("/api/support/feedback",{method:"POST",headers:{"content-type":"application/json","x-mymarriage-request":"1"},body:JSON.stringify({question:lastQuestion.text,answer:lastAnswer.text,consent:true})});
      const result = await response.json() as {ok?:boolean;error?:string};
      if (!response.ok || !result.ok) throw new Error(result.error??"대화를 제공하지 못했습니다.");
      setFeedbackMessage("운영팀에 제공했습니다.");setFeedbackConsent(false);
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
    setError("");setLimited(false);setFeedbackMessage("");setFeedbackConsent(false);
  }

  return <>
    <button className={styles.toggle} type="button" aria-label={open?"고객지원 닫기":"고객지원 열기"} aria-expanded={open} aria-controls="support-panel" onClick={()=>setOpen(!open)}>{open?<X size={21}/>:<><NagyeolAvatar className={styles.avatarToggle}/><Sparkles className={styles.sparkle} size={12}/></>}</button>
    {open&&<section className={styles.panel} id="support-panel" aria-label="고객지원 채팅">
      <header className={styles.header}><div className={styles.agentIdentity}><NagyeolAvatar/><div><strong>나결 <span>나의결혼 상담 도우미</span></strong><small>편하게 물어보세요 · 디지털 상담</small></div></div><button type="button" onClick={()=>setOpen(false)} aria-label="고객지원 닫기"><X size={18}/></button></header>
      {!chatConsented?<div className={styles.consent}>
        <h2>대화 시작 전 확인해 주세요</h2>
        <p>질문은 답변 처리를 위해 서버로 전송됩니다. 대화는 이 브라우저에 저장되며 로그아웃해도 남습니다. 이용 횟수 관리를 위해 계정 또는 기기 기준 이용 기록이 일정 기간 보관됩니다.</p>
        <p>외부 AI가 사용되는 경우 질문 원문 없이 문의 주제와 공개 안내만 전달될 수 있습니다. 개인정보와 결제정보는 입력하지 마세요. 동의는 이 브라우저에 저장되며 언제든 철회할 수 있습니다. 철회 후에도 저장된 대화는 별도로 지워야 합니다.</p>
        <button type="button" onClick={startChat}>동의하고 대화 시작</button>
        {(messages.length>0||stored.invalid)&&<button className={styles.consentClear} type="button" onClick={clearHistory}>저장된 대화 지우기</button>}
        {consentError&&<p className={styles.consentError} role="alert">{consentError}</p>}
        {storageError&&<p className={styles.consentError} role="alert">{storageError}</p>}
      </div>:<>
      <p className={styles.notice}>나결은 디지털 상담 도우미예요. 개인정보와 결제정보는 입력하지 마세요.</p>
      <div className={styles.messages} role="log" aria-live="polite">
        {!messages.length&&<div className={styles.welcome}><div className={styles.agentMessage}><NagyeolAvatar className={styles.avatarSmall}/><div className={styles.botMessage}><p>안녕하세요, 나결이에요.<br/>좋은 인연을 찾는 길, 궁금한 것부터 편하게 이야기해 주세요.</p></div></div><div className={styles.suggestions}><button type="button" onClick={()=>setInput("어떻게 시작하나요?")}>처음 이용해요</button><button type="button" onClick={()=>setInput("멤버십 가격이 얼마인가요?")}>멤버십 안내</button><button type="button" onClick={()=>setInput("결혼 고민이 있어요")}>결혼 고민</button><button type="button" onClick={()=>setInput("파트너 커미션은 얼마인가요?")}>파트너 안내</button></div></div>}
        {messages.map((message,index)=>message.role==="user"?<div key={index} className={styles.userMessage}><p>{message.text}</p></div>:<div key={index} className={styles.agentMessage}><NagyeolAvatar className={styles.avatarSmall}/><div className={styles.botMessage}><p>{message.text}</p>{message.source==="ai"&&<small>AI 일반 안내 · 정확한 내용은 고객센터에서 확인하세요</small>}</div></div>)}
        {pending&&<p className={styles.thinking}>나결이 답변을 준비하고 있어요…</p>}
        <div ref={messagesEnd} aria-hidden="true"/>
      </div>
      {storageError&&<p className={styles.error} role="alert">{storageError}</p>}
      {consentError&&<p className={styles.error} role="alert">{consentError}</p>}
      {saved===unavailable&&!storageError&&<p className={styles.error}>이 브라우저에서는 대화 저장을 사용할 수 없습니다.</p>}
      {stored.invalid&&<p className={styles.error}>저장된 일부 대화를 읽을 수 없습니다. 대화 지우기를 눌러 초기화해 주세요.</p>}
      {error&&<p className={styles.error} role="alert">{error}</p>}
      {limited&&<button className={styles.upgrade} type="button" onClick={()=>{setOpen(false);setPaymentOpen(true);}}>멤버십 알아보기</button>}
      <form className={styles.composer} onSubmit={submit}><label className={styles.srOnly} htmlFor="support-question">고객지원 질문</label><input id="support-question" value={input} onChange={event=>setInput(event.target.value)} placeholder="나결에게 물어보세요" maxLength={500} disabled={pending}/><button type="submit" disabled={pending||!input.trim()}>보내기</button></form>
      <div className={styles.footer}><button type="button" onClick={clearHistory} disabled={pending}>대화 지우기</button><button type="button" onClick={withdrawConsent} disabled={pending||feedbackPending}>동의 철회</button>{supportUrl?<a href={supportUrl} target="_blank" rel="noopener noreferrer">고객센터 ↗</a>:<span>고객센터 링크 준비 중</span>}</div>
      {lastQuestion&&lastAnswer&&<details className={styles.feedback}><summary>답변 개선에 참여하기</summary><p>최근 질문과 답변을 회원 계정 또는 기기 기준으로 운영팀에 제공합니다. 개인정보를 빼고 제공해 주세요. 제공된 내용은 30일 후 지원 요청 또는 운영팀 접속 시 삭제되며, 검토 후 공개 답변에 활용될 수 있습니다.</p><label><input type="checkbox" checked={feedbackConsent} onChange={event=>setFeedbackConsent(event.target.checked)}/>내용 제공과 보관에 동의합니다</label><button type="button" disabled={!feedbackConsent||feedbackPending} onClick={()=>void shareFeedback()}>최근 대화 제공</button>{feedbackMessage&&<small role="status">{feedbackMessage}</small>}</details>}
      <small className={styles.limitNote}>무료 이용은 하루 질문 수가 제한됩니다. 결제·계정 관련 문의는 고객센터를 이용하세요.</small>
      </>}
    </section>}
    <PaymentModal open={paymentOpen} mode="membership" onClose={()=>setPaymentOpen(false)}/>
  </>;
}
