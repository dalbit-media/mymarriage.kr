"use client";

import { useState } from "react";
import styles from "../admin.module.css";

type ReportStatus = "pending" | "reviewed" | "actioned" | "dismissed";

export default function ReportStatusControl({ reportId, initialStatus }: { reportId: string; initialStatus: ReportStatus }) {
  const [status, setStatus] = useState(initialStatus);
  const [nextStatus, setNextStatus] = useState<ReportStatus>(initialStatus === "pending" ? "reviewed" : initialStatus);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const updateStatus = async () => {
    if (busy || nextStatus === status) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/conversation-reports/${encodeURIComponent(reportId)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const result = await response.json() as { status?: ReportStatus; error?: string };
      if (!response.ok || !result.status) throw new Error(result.error ?? "신고 상태를 저장하지 못했습니다.");
      setStatus(result.status);
      setNextStatus(result.status);
    } catch (requestError) {
      console.error("Could not update conversation report", requestError);
      setError(requestError instanceof Error ? requestError.message : "신고 상태를 저장하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  return <div className={styles.reportAction}>
    <select aria-label="신고 처리 상태" value={nextStatus} onChange={(event)=>setNextStatus(event.target.value as ReportStatus)}>
      <option value="pending">검토 대기</option>
      <option value="reviewed">검토 완료</option>
      <option value="actioned">조치 완료</option>
      <option value="dismissed">기각</option>
    </select>
    <button type="button" disabled={busy||nextStatus===status} onClick={()=>void updateStatus()}>{busy?"저장 중…":"저장"}</button>
    {error&&<small role="alert">{error}</small>}
  </div>;
}
