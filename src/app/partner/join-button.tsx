"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function JoinButton() {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const router = useRouter();
  async function join() {
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/partner", { method: "POST" });
      if (!response.ok) {
        const result = await response.json() as { error?: string };
        setError(result.error ?? "파트너 등록에 실패했습니다.");
        return;
      }
      router.refresh();
    } catch {
      setError("서버에 연결하지 못했습니다. 다시 시도해 주세요.");
    } finally {
      setPending(false);
    }
  }
  return <><button type="button" disabled={pending} onClick={join}>{pending ? "등록 중..." : "파트너 등록"}</button>{error && <p role="alert">{error}</p>}</>;
}
