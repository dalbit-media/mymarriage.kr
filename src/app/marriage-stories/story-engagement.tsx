"use client";

import { CornerDownRight, Eye, Heart, MessageCircle } from "lucide-react";
import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { getVisitorId } from "../../lib/visitor-id";
import styles from "./stories.module.css";

type Reply = { id: string; body: string; createdAt: string; nickname: string };
type Comment = { id: string; body: string; createdAt: string; nickname: string; likes: number; liked: boolean; replies: Reply[] };
type Engagement = { views: number; likes: number; liked: boolean; authenticated: boolean; commentCount: number; comments: Comment[] };

export default function StoryEngagement({ slug }: { slug: string }) {
  const [engagement, setEngagement] = useState<Engagement | null>(null);
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [reply, setReply] = useState("");

  useEffect(() => {
    const clientId = getVisitorId();
    const viewKey = `na-ui-gyeol-story-view:${slug}`;
    const viewed = sessionStorage.getItem(viewKey);
    const request = viewed
      ? fetch(`/api/stories/${slug}/engagement?clientId=${encodeURIComponent(clientId)}`)
      : fetch(`/api/stories/${slug}/engagement`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "view", clientId }) });
    sessionStorage.setItem(viewKey, "1");
    void request.then(async (response) => {
      if (response.ok) setEngagement(await response.json() as Engagement);
    });
  }, [slug]);

  const act = async (action: "like" | "comment" | "comment_like" | "reply", body?: string, commentId?: string) => {
    const response = await fetch(`/api/stories/${slug}/engagement`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, body, commentId, clientId: getVisitorId() }),
    });
    const result = await response.json() as Engagement & { error?: string };
    if (!response.ok) throw new Error(result.error ?? "요청을 처리하지 못했습니다.");
    setEngagement(result);
  };

  const interactWithComment = async (action: "comment_like" | "reply", commentId: string, body?: string) => {
    setError("");
    if (!engagement?.authenticated) {
      setError("댓글 좋아요와 답글은 로그인 후 이용할 수 있어요.");
      return;
    }
    try {
      await act(action, body, commentId);
      if (action === "reply") {
        setReply("");
        setReplyingTo(null);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "댓글 반응을 처리하지 못했습니다.");
    }
  };

  const submitComment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!comment.trim()) return;
    setSubmitting(true);
    setError("");
    try {
      await act("comment", comment);
      setComment("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "댓글을 등록하지 못했습니다.");
    } finally {
      setSubmitting(false);
    }
  };

  return <section className={styles.engagement} aria-labelledby="story-conversation-title">
    <div className={styles.engagementBar}>
      <div><Eye aria-hidden="true" /><span>조회</span><strong>{engagement?.views.toLocaleString("ko-KR") ?? "--"}</strong></div>
      <button className={engagement?.liked ? styles.liked : ""} type="button" onClick={() => void act("like").catch(() => setError("좋아요를 반영하지 못했습니다."))} aria-pressed={engagement?.liked ?? false} disabled={!engagement}>
        <Heart aria-hidden="true" fill={engagement?.liked ? "currentColor" : "none"} /><span>좋아요</span><strong>{engagement?.likes.toLocaleString("ko-KR") ?? "--"}</strong>
      </button>
      <div><MessageCircle aria-hidden="true" /><span>댓글</span><strong>{engagement?.commentCount ?? "--"}</strong></div>
    </div>
    <div className={styles.comments}>
      <header><p>READER CONVERSATION</p><h2 id="story-conversation-title">이 글에 관한 이야기</h2></header>
      {engagement?.authenticated ? <form onSubmit={submitComment}>
        <label htmlFor="story-comment">댓글 남기기</label>
        <textarea id="story-comment" value={comment} onChange={(event) => setComment(event.target.value)} maxLength={1000} placeholder="서로를 존중하는 대화를 남겨주세요." />
        <div><span>{comment.length} / 1,000</span><button type="submit" disabled={submitting || !comment.trim()}>{submitting ? "등록 중" : "댓글 등록"}</button></div>
      </form> : <div className={styles.commentLogin}><p>로그인한 회원만 댓글을 남길 수 있어요.</p><Link href={`/signup?next=${encodeURIComponent(`/marriage-stories/${slug}#story-conversation-title`)}`}>로그인하고 참여하기</Link></div>}
      {error && <p className={styles.engagementError} role="alert">{error}</p>}
      <div className={styles.commentList}>{engagement?.comments.length ? engagement.comments.map((item) => <article key={item.id}><div><b>{item.nickname.slice(0, 1)}</b></div><section><header><strong>{item.nickname}</strong><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleDateString("ko-KR")}</time></header><p>{item.body}</p><div className={styles.commentActions}><button className={item.liked ? styles.commentLiked : ""} type="button" aria-pressed={item.liked} onClick={() => void interactWithComment("comment_like", item.id)}><Heart aria-hidden="true" fill={item.liked ? "currentColor" : "none"}/>좋아요 {item.likes}</button><button type="button" onClick={() => { if (!engagement.authenticated) { setError("댓글 좋아요와 답글은 로그인 후 이용할 수 있어요."); return; } setReplyingTo(current => current === item.id ? null : item.id); setReply(""); }}><MessageCircle aria-hidden="true"/>답글 {item.replies.length}</button></div>{replyingTo === item.id && <form className={styles.replyForm} onSubmit={(event) => { event.preventDefault(); if (reply.trim()) void interactWithComment("reply", item.id, reply); }}><label htmlFor={`reply-${item.id}`}>{item.nickname}님에게 답글</label><textarea id={`reply-${item.id}`} value={reply} maxLength={1000} onChange={(event) => setReply(event.target.value)} placeholder="답글을 입력해 주세요."/><div><button type="button" onClick={() => { setReplyingTo(null); setReply(""); }}>취소</button><button type="submit" disabled={!reply.trim()}>답글 등록</button></div></form>} {item.replies.length > 0 && <div className={styles.replyList}>{item.replies.map((response) => <div key={response.id}><CornerDownRight aria-hidden="true"/><section><header><strong>{response.nickname}</strong><time dateTime={response.createdAt}>{new Date(response.createdAt).toLocaleDateString("ko-KR")}</time></header><p>{response.body}</p></section></div>)}</div>}</section></article>) : <p className={styles.noComments}>첫 번째 이야기를 남겨보세요.</p>}</div>
    </div>
  </section>;
}