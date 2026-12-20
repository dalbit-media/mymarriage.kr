"use client";

import Image from "next/image";
import Link from "next/link";
import { Heart, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import ProfileLikeButton from "../profile-like-button";
import styles from "./received-likes.module.css";

type ReceivedLike = {
  senderUserId: string;
  senderName: string;
  senderRole: string;
  senderAge: string;
  senderImage: string;
  likedPhoto: string;
  likedPhotoAvailable: boolean;
  likedPhotoIndex: number;
  createdAt: string;
  matched: boolean;
  conversationId: string | null;
  canMessage: boolean;
};

export default function ReceivedLikes({ embedded = false, onCountChange }: { embedded?: boolean; onCountChange?: (count: number) => void }) {
  const [likes, setLikes] = useState<ReceivedLike[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const loadLikes = async () => {
      try {
        const response = await fetch("/api/profile-likes", { cache: "no-store" });
        const result = await response.json() as { likes?: ReceivedLike[]; error?: string };
        if (!response.ok || !Array.isArray(result.likes)) throw new Error(result.error ?? "받은 좋아요를 불러오지 못했습니다.");
        if (active) {
          setLikes(result.likes);
          onCountChange?.(result.likes.length);
          setError("");
        }
      } catch (requestError) {
        if (!active) return;
        console.error("Could not load received profile likes", requestError);
        setError(requestError instanceof Error ? requestError.message : "받은 좋아요를 불러오지 못했습니다.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadLikes();
    const interval = window.setInterval(() => void loadLikes(), 15000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [onCountChange]);

  return <section className={`${styles.panel} ${embedded ? styles.embedded : ""}`}>
    {!embedded&&<header className={styles.heading}>
      <div><p>PHOTO LIKES</p><h2>나에게 마음을 보낸 인연</h2></div>
      <span>{likes.length}개의 좋아요</span>
    </header>}
    {error&&<p className={styles.error} role="alert">{error}</p>}
    {loading?<p className={styles.empty}>받은 좋아요를 불러오고 있어요.</p>:likes.length?<div className={styles.list}>
      {likes.map((like) => <article className={styles.like} key={`${like.senderUserId}-${like.likedPhotoIndex}-${like.createdAt}`}>
        <div className={styles.personPhoto}>
          {like.senderImage?<Image src={like.senderImage} alt={`${like.senderName} 프로필 사진`} width={96} height={120} unoptimized={like.senderImage.startsWith("data:")}/>:<UserRound aria-hidden="true" size={32}/>}
          {like.senderImage&&<ProfileLikeButton profileId={like.senderUserId}/>}
        </div>
        <div className={styles.details}>
          <Link className={styles.name} href={`/profiles/${encodeURIComponent(like.senderUserId)}`}>{like.senderName}</Link>
          <p>{[like.senderRole,like.senderAge].filter(Boolean).join(" · ")}</p>
          <strong><Heart aria-hidden="true" size={15} fill="currentColor"/> 내 사진 {like.likedPhotoIndex+1}에 좋아요를 보냈어요</strong>
          {like.likedPhotoAvailable&&<Image className={styles.likedPhoto} src={like.likedPhoto} alt={`좋아요를 받은 내 프로필 사진 ${like.likedPhotoIndex+1}`} width={90} height={112} unoptimized={like.likedPhoto.startsWith("data:")}/>}
          {like.matched&&like.conversationId&&<Link className={styles.conversationLink} href={`/profile?tab=messages&conversation=${encodeURIComponent(like.conversationId)}`}>{like.canMessage?"대화 시작하기":"대화 보기"}</Link>}
        </div>
      </article>)}
    </div>:!embedded&&<div className={styles.empty}><b>아직 받은 좋아요가 없어요</b><p>누군가 내 프로필 사진에 마음을 표시하면 여기에서 확인할 수 있어요.</p></div>}
  </section>;
}
