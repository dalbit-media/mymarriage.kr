"use client";

import { Check, Link2, Share2 } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import styles from "./share-button.module.css";

export default function ShareButton({ title, description, path, image, label = "공유하기", tone = "light" }:{
  title: string;
  description: string;
  path: string;
  image: string;
  label?: string;
  tone?: "light" | "dark";
}) {
  const [status, setStatus] = useState<"idle" | "copied" | "shared">("idle");
  const [pending, setPending] = useState<"share" | "copy" | null>(null);
  const [error, setError] = useState("");
  const [link, setLink] = useState("");

  async function perform(action: "share" | "copy") {
    const nativeShare = action === "share" && typeof navigator.share === "function";
    setPending(action); setStatus("idle"); setError("");
    try {
      const url = new URL(path, location.origin).href;
      setLink(url);
      if (nativeShare) {
        await navigator.share({ title, text: description, url });
        setStatus("shared");
      } else {
        if (!navigator.clipboard?.writeText) throw new Error("Clipboard is unavailable");
        await navigator.clipboard.writeText(url);
        setStatus("copied");
      }
    } catch (error) {
      if (nativeShare && error instanceof DOMException && error.name === "AbortError") return;
      setError("공유하지 못했습니다. 아래 링크를 직접 복사해 주세요.");
    } finally {
      setPending(null);
    }
  }

  return <section className={`${styles.share} ${tone === "dark" ? styles.dark : ""}`} aria-label="콘텐츠 공유">
    <div className={styles.actions}>
      <button className={styles.primary} type="button" disabled={pending !== null} onClick={() => void perform("share")}>
        {status === "idle" ? <Share2 aria-hidden="true" /> : <Check aria-hidden="true" />}
        {pending === "share" ? "공유 중..." : status === "copied" ? "링크 복사됨" : status === "shared" ? "공유 완료" : label}
      </button>
      <button type="button" disabled={pending !== null} onClick={() => void perform("copy")}><Link2 aria-hidden="true" />{pending === "copy" ? "복사 중..." : "링크 복사"}</button>
    </div>
    {status !== "idle" && <p className={styles.feedback} role="status">{status === "copied" ? "링크를 복사했습니다. 원하는 대화에 붙여 넣어 보세요." : "콘텐츠를 공유했습니다."}</p>}
    {error && <div className={styles.error}><p role="alert">{error}</p><input aria-label="공유 링크" value={link} readOnly onFocus={event => event.currentTarget.select()} /></div>}
    <details className={styles.details}>
      <summary>공유 미리보기</summary>
      <div className={styles.preview}>
        <Image src={image} alt={`${title} 공유 미리보기`} width={1200} height={630} unoptimized />
        <div><small>나의결혼</small><h3>{title}</h3><p>{description}</p></div>
      </div>
      <p className={styles.notice}>받는 앱에 따라 미리보기 모양이 달라질 수 있습니다.</p>
    </details>
  </section>;
}
