"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import styles from "./partner.module.css";

export default function JoinButton() {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const router = useRouter();
  async function join() {
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/partner", { method: "POST", headers: { "x-partner-registration": "1" } });
      const result = await response.json() as { ok?: boolean; error?: string };
      if (!response.ok || result.ok !== true) {
        setError(result.error ?? "파트너 등록에 실패했습니다.");
        return;
      }
      router.push("/admin");
      router.refresh();
    } catch {
      setError("서버에 연결하지 못했습니다. 다시 시도해 주세요.");
    } finally {
      setPending(false);
    }
  }
  return <div className={styles.joinAction}><button className={styles.primaryButton} type="button" disabled={pending} onClick={join}>{pending ? "등록 중..." : "파트너로 시작하기"}<ArrowUpRight size={18} aria-hidden="true"/></button>{error && <p className={styles.joinError} role="alert">{error}</p>}</div>;
}
