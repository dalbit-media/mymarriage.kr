"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { partnerCommissionRate } from "../../../lib/payment-plans";
import styles from "../admin.module.css";

export default function CommissionAction({ partnerUserId, commissionPercent }: { partnerUserId: string; commissionPercent: number }) {
  const [percent, setPercent] = useState(String(commissionPercent));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const router = useRouter();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true); setError(""); setSaved(false);
    try {
      const response = await fetch("/api/admin/partners/commission", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ partnerUserId, commissionPercent: Number(percent) }) });
      const result = await response.json() as { ok?: boolean; error?: string };
      if (!response.ok || result.ok !== true) { setError(result.error ?? "커미션을 저장하지 못했습니다."); return; }
      setSaved(true);
      router.refresh();
    } catch {
      setError("서버에 연결하지 못했습니다. 다시 시도해 주세요.");
    } finally { setPending(false); }
  }
  return <form className={styles.commissionAction} onSubmit={submit}>
    <label><input aria-label="파트너 커미션 비율" type="number" min={partnerCommissionRate * 100} max={100} step={0.25} value={percent} disabled={pending} onChange={event=>{setPercent(event.target.value);setSaved(false)}} required/>%</label>
    <button disabled={pending}>{pending ? "저장 중..." : "저장"}</button>
    {error&&<small role="alert">{error}</small>}
    {saved&&<small className={styles.settingsMessage} role="status">이후 결제에 적용됩니다.</small>}
  </form>;
}
