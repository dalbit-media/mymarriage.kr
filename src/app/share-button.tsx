"use client";

import { Check, Link2, Share2 } from "lucide-react";
import { useState } from "react";
import styles from "./share-button.module.css";

export default function ShareButton({ title, description, path, tone = "light" }:{
  title: string;
  description: string;
  path: string;
  tone?: "light" | "dark";
}) {
  const [status, setStatus] = useState<"idle" | "copied" | "shared">("idle");
  const [pending, setPending] = useState<"share" | "copy" | null>(null);
  const [manualLink, setManualLink] = useState("");

  async function perform(action: "share" | "copy") {
    const nativeShare = action === "share" && typeof navigator.share === "function";
    setPending(action); setStatus("idle"); setManualLink("");
    const url = new URL(path, location.origin).href;
    try {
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
      setManualLink(url);
    } finally {
      setPending(null);
    }
  }

  return <section className={`${styles.share} ${tone === "dark" ? styles.dark : ""}`} aria-label="콘텐츠 공유">
    <div className={styles.actions}>
      <button className={styles.primary} type="button" disabled={pending !== null} onClick={() => void perform("share")}>
        {status === "shared" ? <Check aria-hidden="true" /> : <Share2 aria-hidden="true" />}
        {pending === "share" ? "공유 중" : "공유"}
      </button>
      <button type="button" disabled={pending !== null} onClick={() => void perform("copy")}><Link2 aria-hidden="true" />{pending === "copy" ? "복사 중..." : "링크 복사"}</button>
    </div>
    {status !== "idle" && <p className={styles.feedback} role="status">{status === "copied" ? "링크를 복사했습니다. 원하는 곳에 붙여 넣어 보세요." : "선택한 앱에서 공유를 계속해 주세요."}</p>}
    {manualLink && <div className={styles.error}><p role="alert">자동 복사를 완료하지 못했습니다. 아래 링크를 직접 선택해 복사해 주세요.</p><input aria-label="복사할 공유 링크" value={manualLink} readOnly onFocus={event => event.currentTarget.select()} /></div>}
  </section>;
}
