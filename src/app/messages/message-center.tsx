"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, ChevronLeft, Flag, LogOut, MessageCircle, Send, UserRound, X } from "lucide-react";
import { FormEvent, KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import styles from "./messages.module.css";

type Conversation = {
  id: string;
  otherUserId: string;
  name: string;
  role: string;
  age: string;
  image: string;
  lastMessageId: string | null;
  lastMessage: string | null;
  lastSenderUserId: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
  leftByUserId: string | null;
  leftAt: string | null;
  blockedByUserId: string | null;
  updatedAt: string;
};

type Message = {
  id: string;
  senderUserId: string;
  body: string;
  createdAt: string;
  mine: boolean;
  read: boolean;
};

type ReportReason = "spam" | "harassment" | "inappropriate" | "impersonation" | "other";

const reportReasons: { value: ReportReason; label: string }[] = [
  { value: "spam", label: "스팸·홍보" },
  { value: "harassment", label: "괴롭힘·불쾌한 메시지" },
  { value: "inappropriate", label: "부적절한 사진·내용" },
  { value: "impersonation", label: "사칭·허위 정보" },
  { value: "other", label: "기타" },
];

function displayTime(value: string) {
  return new Date(value).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
}

function displayDate(value: string) {
  return new Date(value).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" });
}

export default function MessageCenter({ userId, initialConversationId, embedded = false }: { userId: string; initialConversationId: string; embedded?: boolean }) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState(initialConversationId);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadedThreadId, setLoadedThreadId] = useState("");
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [listLoading, setListLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [connection, setConnection] = useState<{ conversationId: string; connected: boolean }>({ conversationId: "", connected: false });
  const [listError, setListError] = useState("");
  const [threadError, setThreadError] = useState("");
  const [notice, setNotice] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<ReportReason>("spam");
  const [reportDetails, setReportDetails] = useState("");
  const [reportBusy, setReportBusy] = useState(false);
  const [reportError, setReportError] = useState("");
  const threadRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const scrollHeightBeforeOlder = useRef<number | null>(null);
  const initializedSelection = useRef(false);
  const selected = conversations.find((conversation) => conversation.id === selectedId) ?? null;
  const threadLoading = Boolean(selectedId && loadedThreadId !== selectedId);
  const connected = connection.conversationId === selectedId && connection.connected;

  const refreshConversations = useCallback(async () => {
    const response = await fetch("/api/conversations", { cache: "no-store" });
    const result = await response.json() as { conversations?: Conversation[]; error?: string };
    if (!response.ok || !Array.isArray(result.conversations)) throw new Error(result.error ?? "대화 목록을 불러오지 못했습니다.");
    setConversations(result.conversations);
    const shouldChooseInitial = !initializedSelection.current;
    initializedSelection.current = true;
    setSelectedId((current) => {
      if (current && result.conversations?.some((conversation) => conversation.id === current)) return current;
      if (current) return result.conversations?.[0]?.id ?? "";
      if (!shouldChooseInitial) return "";
      if (initialConversationId && result.conversations?.some((conversation) => conversation.id === initialConversationId)) return initialConversationId;
      return embedded ? "" : result.conversations?.[0]?.id ?? "";
    });
    setListError("");
    setListLoading(false);
  }, [initialConversationId, embedded]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        await refreshConversations();
      } catch (error) {
        if (!active) return;
        console.error("Could not load conversation list", error);
        setListError(error instanceof Error ? error.message : "대화 목록을 불러오지 못했습니다.");
        setListLoading(false);
      }
    };
    void load();
    const interval = window.setInterval(() => void load(), 10000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [refreshConversations]);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    const loadLatest = async () => {
      try {
        const response = await fetch(`/api/conversations/${encodeURIComponent(selectedId)}/messages?limit=50`, { cache: "no-store" });
        const result = await response.json() as { messages?: Message[]; hasMore?: boolean; error?: string };
        if (!response.ok || !Array.isArray(result.messages)) throw new Error(result.error ?? "메시지를 불러오지 못했습니다.");
        if (!active) return;
        setMessages(result.messages);
        setHasMore(Boolean(result.hasMore));
        setThreadError("");
        setLoadedThreadId(selectedId);
        bottomRef.current?.scrollIntoView({ behavior: "smooth" });
        void refreshConversations().catch((error: unknown) => console.error("Could not refresh conversations", error));
      } catch (error) {
        if (!active) return;
        console.error("Could not load conversation messages", error);
        setThreadError(error instanceof Error ? error.message : "메시지를 불러오지 못했습니다.");
        setLoadedThreadId(selectedId);
      }
    };
    void loadLatest();
    const events = new EventSource(`/api/conversations/${encodeURIComponent(selectedId)}/events`);
    events.onopen = () => setConnection({ conversationId: selectedId, connected: true });
    events.onerror = () => setConnection({ conversationId: selectedId, connected: false });
    events.addEventListener("sync", () => {
      void loadLatest();
      void refreshConversations().catch((error: unknown) => console.error("Could not refresh conversations", error));
    });
    events.addEventListener("unavailable", () => {
      setThreadError("이 대화는 더 이상 사용할 수 없습니다.");
      events.close();
    });
    return () => {
      active = false;
      events.close();
    };
  }, [selectedId, refreshConversations]);

  useEffect(() => {
    if (scrollHeightBeforeOlder.current !== null && threadRef.current) {
      threadRef.current.scrollTop = threadRef.current.scrollHeight - scrollHeightBeforeOlder.current;
      scrollHeightBeforeOlder.current = null;
    }
  }, [messages]);

  const filteredConversations = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("ko-KR");
    return query ? conversations.filter((conversation) => `${conversation.name} ${conversation.role} ${conversation.age}`.toLocaleLowerCase("ko-KR").includes(query)) : conversations;
  }, [conversations, search]);

  const loadOlder = async () => {
    if (!selectedId || !messages.length || loadingOlder || !hasMore) return;
    const first = messages[0];
    setLoadingOlder(true);
    setThreadError("");
    if (threadRef.current) scrollHeightBeforeOlder.current = threadRef.current.scrollHeight;
    try {
      const query = new URLSearchParams({ limit: "50", before: first.createdAt, beforeId: first.id });
      const response = await fetch(`/api/conversations/${encodeURIComponent(selectedId)}/messages?${query}`, { cache: "no-store" });
      const result = await response.json() as { messages?: Message[]; hasMore?: boolean; error?: string };
      if (!response.ok || !Array.isArray(result.messages)) throw new Error(result.error ?? "이전 메시지를 불러오지 못했습니다.");
      setMessages((current) => [...result.messages!, ...current]);
      setHasMore(Boolean(result.hasMore));
    } catch (error) {
      scrollHeightBeforeOlder.current = null;
      console.error("Could not load older messages", error);
      setThreadError(error instanceof Error ? error.message : "이전 메시지를 불러오지 못했습니다.");
    } finally {
      setLoadingOlder(false);
    }
  };

  const sendMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected || !draft.trim() || sending || selected.leftByUserId || selected.blockedByUserId) return;
    setSending(true);
    setThreadError("");
    try {
      const response = await fetch(`/api/conversations/${encodeURIComponent(selected.id)}/messages`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body: draft }),
      });
      const result = await response.json() as { message?: Message; error?: string };
      if (!response.ok || !result.message) throw new Error(result.error ?? "메시지를 보내지 못했습니다.");
      setMessages((current) => [...current, result.message!]);
      setDraft("");
      void refreshConversations().catch((error: unknown) => console.error("Could not refresh conversations", error));
      window.setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 0);
    } catch (error) {
      console.error("Could not send message", error);
      setThreadError(error instanceof Error ? error.message : "메시지를 보내지 못했습니다.");
    } finally {
      setSending(false);
    }
  };

  const submitReport = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected || reportBusy) return;
    setReportBusy(true);
    setReportError("");
    try {
      const response = await fetch(`/api/conversations/${encodeURIComponent(selected.id)}/reports`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reason: reportReason, details: reportDetails }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "신고를 접수하지 못했습니다.");
      setReportOpen(false);
      setReportDetails("");
      setNotice("신고가 접수되어 이 대화가 차단됐어요. 운영팀이 확인하겠습니다.");
      await refreshConversations();
    } catch (error) {
      console.error("Could not submit conversation report", error);
      setReportError(error instanceof Error ? error.message : "신고를 접수하지 못했습니다.");
    } finally {
      setReportBusy(false);
    }
  };

  const leaveConversation = async () => {
    if (!selected || selected.leftByUserId || selected.blockedByUserId) return;
    if (!window.confirm("대화를 나가면 메시지 전송이 중단됩니다. 다시 좋아요를 보내기 전까지 상대도 메시지를 보낼 수 없어요.")) return;
    setThreadError("");
    try {
      const response = await fetch(`/api/conversations/${encodeURIComponent(selected.id)}/leave`, { method: "POST" });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "대화를 나가지 못했습니다.");
      setNotice("대화에서 나왔어요. 다시 좋아요를 보내면 대화를 재개할 수 있습니다.");
      await refreshConversations();
    } catch (error) {
      console.error("Could not leave conversation", error);
      setThreadError(error instanceof Error ? error.message : "대화를 나가지 못했습니다.");
    }
  };

  const reconnect = async () => {
    if (!selected || selected.leftByUserId !== userId || selected.blockedByUserId) return;
    setThreadError("");
    try {
      const response = await fetch(`/api/conversations/${encodeURIComponent(selected.id)}/reconnect`, { method: "POST" });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "대화를 재개하지 못했습니다.");
      setNotice("다시 마음을 전했어요. 대화를 이어가 보세요.");
      await refreshConversations();
    } catch (error) {
      console.error("Could not reconnect conversation", error);
      setThreadError(error instanceof Error ? error.message : "대화를 재개하지 못했습니다.");
    }
  };

  const onComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  };

  return <section className={`${styles.page} ${embedded?styles.embedded:""}`} aria-label="메시지">
    <header className={styles.pageHeader}>
      {!embedded&&<Link href="/profile"><ArrowLeft aria-hidden="true" size={17}/>내 프로필</Link>}
      <div><p>YOUR CONVERSATIONS</p><h1>메시지</h1></div>
      <span>서로 존중하는 대화를 나눠요</span>
    </header>
    {notice&&<p className={styles.notice} role="status">{notice}<button type="button" aria-label="알림 닫기" onClick={()=>setNotice("")}><X size={15}/></button></p>}
    <div className={styles.inbox}>
      <aside className={`${styles.sidebar} ${selectedId?styles.sidebarHasSelection:""}`} aria-label="매칭된 인연">
        <div className={styles.sidebarHeading}><h2>매칭된 인연</h2><span>{conversations.length}</span></div>
        <label className={styles.search}><span className={styles.srOnly}>대화 검색</span><input type="search" value={search} onChange={(event)=>setSearch(event.target.value)} placeholder="이름으로 검색"/></label>
        {listError&&<p className={styles.error} role="alert">{listError}</p>}
        {listLoading?<p className={styles.empty}>대화를 불러오고 있어요.</p>:filteredConversations.length?<div className={styles.conversationList}>
          {filteredConversations.map((conversation) => <button
            type="button"
            className={`${styles.conversationItem} ${selectedId===conversation.id?styles.conversationSelected:""}`}
            key={conversation.id}
            onClick={()=>{setNotice("");setSelectedId(conversation.id)}}
            aria-current={selectedId===conversation.id?"page":undefined}
          >
            <span className={styles.avatar}>{conversation.image?<Image src={conversation.image} alt="" width={54} height={54} unoptimized={conversation.image.startsWith("data:")}/>:<UserRound aria-hidden="true" size={22}/>}</span>
            <span className={styles.conversationText}><strong>{conversation.name}</strong><small>{conversation.blockedByUserId?"대화 차단됨":conversation.leftByUserId?"대화가 중단됐어요":conversation.lastMessage||"서로 인사를 나눠 보세요"}</small></span>
            <span className={styles.conversationMeta}>{conversation.lastMessageAt&&<time>{displayTime(conversation.lastMessageAt)}</time>}{conversation.unreadCount>0&&<b>{conversation.unreadCount>99?"99+":conversation.unreadCount}</b>}</span>
          </button>)}
        </div>:<div className={styles.empty}><MessageCircle aria-hidden="true" size={26}/><b>{search?"검색 결과가 없어요":"아직 매칭된 인연이 없어요"}</b><p>{search?"이름을 바꿔 다시 검색해 보세요":"서로 좋아요를 보내면 매칭된 인연이 연락처에 표시되고 대화를 시작할 수 있어요."}</p>{!search&&<Link href="/profile?tab=browse">인연 둘러보기</Link>}</div>}
      </aside>

      <section className={`${styles.thread} ${selectedId?styles.threadHasSelection:""}`} aria-label="대화 내용">
        {selected?<>
          <header className={styles.threadHeader}>
            <button type="button" className={styles.backToList} onClick={()=>setSelectedId("")} aria-label="대화 목록으로 돌아가기"><ChevronLeft size={20}/></button>
            <span className={styles.threadAvatar}>{selected.image?<Image src={selected.image} alt="" width={46} height={46} unoptimized={selected.image.startsWith("data:")}/>:<UserRound aria-hidden="true" size={20}/>}</span>
            <div className={styles.threadPerson}><Link href={`/profiles/${encodeURIComponent(selected.otherUserId)}`}>{selected.name}<ArrowUpRight aria-hidden="true" size={13}/></Link><small>{[selected.role,selected.age].filter(Boolean).join(" · ")||"서로 마음이 닿았어요"}</small></div>
            <span className={`${styles.connection} ${connected?styles.connected:""}`}><i/>{connected?"실시간 연결":"연결 중"}</span>
            {!selected.blockedByUserId&&selected.leftByUserId!==userId&&<button type="button" className={styles.iconAction} aria-label="대화 신고" title="대화 신고" onClick={()=>{setReportOpen(true);setReportError("")}}><Flag size={17}/></button>}
            {!selected.leftByUserId&&!selected.blockedByUserId&&<button type="button" className={styles.iconAction} aria-label="대화 나가기" title="대화 나가기" onClick={()=>void leaveConversation()}><LogOut size={17}/></button>}
          </header>
          {selected.blockedByUserId?<div className={styles.stateBanner}><Flag size={17}/>{selected.blockedByUserId===userId?"신고가 접수되어 이 대화가 차단됐어요.":"신고로 인해 이 대화는 차단되어 있어요."}</div>
          :selected.leftByUserId?<div className={styles.stateBanner}>{selected.leftByUserId===userId?<><span>대화에서 나왔어요. 다시 좋아요를 보내면 메시지를 재개할 수 있어요.</span><button type="button" onClick={()=>void reconnect()}>다시 좋아요 보내기</button></>:<span>상대가 대화를 나갔어요. 상대가 다시 좋아요를 보낼 때까지 메시지를 보낼 수 없습니다.</span>}</div>:<div className={styles.safetyNote}>개인정보나 금전 정보를 서둘러 공유하지 마세요. 불편한 상황은 언제든 신고할 수 있어요.</div>}
          <div className={styles.messageThread} ref={threadRef} aria-live="polite">
            {hasMore&&<button className={styles.loadOlder} type="button" disabled={loadingOlder} onClick={()=>void loadOlder()}>{loadingOlder?"불러오는 중…":"이전 메시지 보기"}</button>}
            {threadLoading&&!messages.length?<p className={styles.empty}>메시지를 불러오고 있어요.</p>:messages.length?messages.map((message,index)=><div className={styles.messageRow} key={message.id}>
              {(index===0||displayDate(messages[index-1].createdAt)!==displayDate(message.createdAt))&&<time className={styles.dayDivider}>{displayDate(message.createdAt)}</time>}
              <div className={`${styles.bubble} ${message.mine?styles.ownBubble:""}`}><p>{message.body}</p><small>{displayTime(message.createdAt)}{message.mine&&index===messages.length-1&&(message.read?<span> · 읽음</span>:<span> · 전송됨</span>)}</small></div>
            </div>):<div className={styles.empty}><MessageCircle aria-hidden="true" size={26}/><b>첫 인사를 건네 보세요</b><p>부담 없이 프로필에서 인상 깊었던 점을 이야기해 보세요.</p></div>}
            {threadError&&<p className={styles.error} role="alert">{threadError}</p>}
            <div ref={bottomRef}/>
          </div>
          <form className={styles.composer} onSubmit={(event)=>void sendMessage(event)}>
            <label htmlFor="message-composer" className={styles.srOnly}>메시지 작성</label>
            <textarea id="message-composer" value={draft} onChange={(event)=>setDraft(event.target.value)} onKeyDown={onComposerKeyDown} maxLength={2000} placeholder={selected.leftByUserId||selected.blockedByUserId?"대화를 다시 시작할 수 없습니다.":"메시지를 입력하세요. Enter 전송 · Shift+Enter 줄 바꿈"} disabled={sending||Boolean(selected.leftByUserId)||Boolean(selected.blockedByUserId)} rows={2}/>
            <div className={styles.composerFooter}><span>{draft.length}/2,000 · 메시지는 안전을 위해 신고 검토에 활용될 수 있어요.</span><button type="submit" disabled={sending||!draft.trim()||Boolean(selected.leftByUserId)||Boolean(selected.blockedByUserId)} aria-label="메시지 보내기">{sending?"전송 중":<><Send size={16}/> 보내기</>}</button></div>
          </form>
        </>:<div className={styles.noSelection}><MessageCircle aria-hidden="true" size={34}/><h2>대화를 선택해 주세요</h2><p>서로 마음이 닿은 인연과 안전하게 대화할 수 있어요.</p></div>}
      </section>
    </div>
    {reportOpen&&selected&&<div className={styles.dialogBackdrop}>
      <section className={styles.reportDialog} role="dialog" aria-modal="true" aria-labelledby="report-title">
        <button type="button" className={styles.closeDialog} aria-label="신고 창 닫기" onClick={()=>setReportOpen(false)}><X size={19}/></button>
        <p>SAFETY CENTER</p><h2 id="report-title">대화 신고</h2>
        <form onSubmit={(event)=>void submitReport(event)}>
          <fieldset><legend>신고 사유</legend>{reportReasons.map((reason)=><label key={reason.value}><input type="radio" name="report-reason" value={reason.value} checked={reportReason===reason.value} onChange={()=>setReportReason(reason.value)}/>{reason.label}</label>)}</fieldset>
          <label className={styles.reportDetails}>상세 내용 <small>선택 · 최대 1,000자</small><textarea value={reportDetails} maxLength={1000} onChange={(event)=>setReportDetails(event.target.value)} rows={4} placeholder="상황을 설명해 주세요."/></label>
          <p className={styles.reportWarning}>신고 후 해당 회원과의 대화가 차단되며, 운영팀이 검토합니다.</p>
          {reportError&&<p className={styles.error} role="alert">{reportError}</p>}
          <div className={styles.dialogActions}><button type="button" onClick={()=>setReportOpen(false)}>취소</button><button type="submit" disabled={reportBusy}>{reportBusy?"접수 중…":"신고하고 차단"}</button></div>
        </form>
      </section>
    </div>}
  </section>;
}
