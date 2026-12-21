"use client";

import { useState } from "react";

export default function CopyPromoCode({ code }: { code: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");

  async function copy() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(code);
      setStatus("copied");
    } catch {
      setStatus("manual");
    }
  }

  return <div>
    <code>{code}</code>{" "}<button type="button" onClick={() => void copy()}>코드 복사</button>
    {status === "copied" && <span role="status"> 복사했어요.</span>}
    {status === "manual" && <div><p role="alert">자동 복사에 실패했어요. 코드를 직접 복사해 주세요.</p><input aria-label="복사할 프로모션 코드" value={code} readOnly onFocus={event => event.currentTarget.select()} /></div>}
  </div>;
}
