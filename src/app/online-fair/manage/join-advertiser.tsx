"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import styles from "../../partner/partner.module.css";

export default function JoinAdvertiser() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  async function join() {
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/advertiser", { method: "POST", headers: { "x-advertiser-registration": "1" } });
      const result = await response.json() as { ok?: boolean; error?: string };
      if (!response.ok || result.ok !== true) {
        setError(result.error ?? "광고 등록에 실패했습니다.");
        return;
      }
      router.push("/admin/ads");
      router.refresh();
    } catch {
      setError("서버에 연결하지 못했습니다. 다시 시도해 주세요.");
    } finally {
      setPending(false);
    }
  }

  return <div className={styles.joinAction}><button className={styles.primaryButton} type="button" disabled={pending} onClick={join}>{pending ? "등록 중..." : "광고 관리 시작하기"}</button>{error && <p className={styles.joinError} role="alert">{error}</p>}</div>;
}
