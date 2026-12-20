"use client";

import Link from "next/link";
import { Heart } from "lucide-react";
import { useEffect, useState } from "react";
import styles from "./profile-like-button.module.css";

type LikeStatus = {
  liked: boolean;
  matched: boolean;
  conversationId: string | null;
  canMessage: boolean;
  reconnectRequired: boolean;
  blocked: boolean;
};

const emptyStatus: LikeStatus = {
  liked: false,
  matched: false,
  conversationId: null,
  canMessage: false,
  reconnectRequired: false,
  blocked: false,
};

export default function ProfileLikeButton({ profileId, photoIndex = 0 }: { profileId: string; photoIndex?: number }) {
  const [status, setStatus] = useState(emptyStatus);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void fetch(`/api/profiles/${encodeURIComponent(profileId)}/likes?photoIndex=${photoIndex}`, { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json() as LikeStatus & { error?: string };
        if (!response.ok) throw new Error(result.error ?? "좋아요 상태를 불러오지 못했습니다.");
        if (active) setStatus(result);
      })
      .catch((requestError: unknown) => {
        if (!active) return;
        console.error("Could not load profile like status", requestError);
        setError(requestError instanceof Error ? requestError.message : "좋아요 상태를 불러오지 못했습니다.");
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [profileId, photoIndex]);

  const likePhoto = async () => {
    if (busy || (status.liked && !status.reconnectRequired)) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/profiles/${encodeURIComponent(profileId)}/likes?photoIndex=${photoIndex}`, { method: "PUT" });
      const result = await response.json() as { liked?: boolean; matched?: boolean; conversationId?: string | null; canMessage?: boolean; reconnectRequired?: boolean; blocked?: boolean; error?: string };
      if (!response.ok || typeof result.liked !== "boolean") throw new Error(result.error ?? "좋아요를 보내지 못했습니다.");
      setStatus({
        liked: result.liked,
        matched: Boolean(result.matched),
        conversationId: result.conversationId ?? null,
        canMessage: Boolean(result.canMessage),
        reconnectRequired: Boolean(result.reconnectRequired),
        blocked: Boolean(result.blocked),
      });
    } catch (requestError) {
      console.error("Could not send profile like", requestError);
      setError(requestError instanceof Error ? requestError.message : "좋아요를 보내지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  const canSendLike = !status.liked || status.reconnectRequired;
  return <div className={styles.container}>
    <button
      className={styles.button}
      type="button"
      aria-label={status.reconnectRequired ? "좋아요를 다시 보내 대화 재개" : status.liked ? "좋아요를 보냈습니다" : "이 사진에 좋아요"}
      aria-pressed={status.liked}
      title={status.reconnectRequired ? "좋아요를 다시 보내 대화 재개" : status.liked ? "좋아요를 보냈어요" : "좋아요"}
      disabled={busy || (!canSendLike && !error)}
      onClick={() => void likePhoto()}
    >
      <Heart aria-hidden="true" size={20} fill={status.liked ? "currentColor" : "none"}/>
    </button>
    {status.matched&&!status.blocked&&status.conversationId&&<Link className={styles.messageLink} href={`/profile?tab=messages&conversation=${encodeURIComponent(status.conversationId)}`}>대화 열기</Link>}
    {status.blocked&&<span className={styles.status} role="status">신고 접수된 대화</span>}
    {status.matched&&!status.canMessage&&!status.blocked&&!status.reconnectRequired&&<span className={styles.status} role="status">대화가 중단됐어요</span>}
    {status.reconnectRequired&&<span className={styles.status} role="status">다시 좋아요를 보내 대화를 이어가세요</span>}
    {status.liked&&!status.matched&&!status.reconnectRequired&&<span className={styles.status} role="status">좋아요를 보냈어요</span>}
    {error&&<span className={styles.error} role="alert">{error}</span>}
  </div>;
}
