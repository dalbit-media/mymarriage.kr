"use client";

import { Check, Share2 } from "lucide-react";
import { useState } from "react";
import styles from "./stories.module.css";

export default function ShareButton({ title, description }:{ title:string; description:string }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    if (navigator.share) {
      await navigator.share({ title, text: description, url: location.href });
      return;
    }
    await navigator.clipboard.writeText(location.href);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return <div className={styles.share}>
    <button type="button" onClick={share}>{copied ? <Check aria-hidden="true" /> : <Share2 aria-hidden="true" />}{copied ? "링크 복사됨" : "이 글 공유하기"}</button>
  </div>;
}
