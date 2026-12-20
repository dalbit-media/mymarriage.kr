"use client";

import { Heart } from "lucide-react";
import { useEffect, useState } from "react";
import styles from "./profile-save-button.module.css";

export default function ProfileSaveButton({ profileId, initialSaved, compact = false }: { profileId: string; initialSaved?: boolean; compact?: boolean }) {
  const [saved, setSaved] = useState(initialSaved ?? false);
  const [busy, setBusy] = useState(initialSaved === undefined);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const loadSaved = async () => {
      try {
        const response = await fetch(`/api/profiles/${encodeURIComponent(profileId)}/save`, { cache: "no-store" });
        const result = await response.json() as { saved?: boolean; error?: string };
        if (!response.ok || typeof result.saved !== "boolean") throw new Error(result.error ?? "프로필 저장 상태를 불러오지 못했습니다.");
        if (active) { setSaved(result.saved); setError(""); }
      } catch (requestError) {
        if (!active) return;
        console.error("Could not load saved profile", requestError);
        setError(requestError instanceof Error ? requestError.message : "프로필 저장 상태를 불러오지 못했습니다.");
      } finally {
        if (active) setBusy(false);
      }
    };
    void loadSaved();
    const syncSaved = (event: Event) => {
      const detail: unknown = event instanceof CustomEvent ? event.detail : null;
      if (typeof detail === "object" && detail !== null && "profileId" in detail && detail.profileId === profileId && "saved" in detail && typeof detail.saved === "boolean") {
        setSaved(detail.saved);
      }
    };
    window.addEventListener("na-ui-gyeol:profile-saved", syncSaved);
    return () => { active = false; window.removeEventListener("na-ui-gyeol:profile-saved", syncSaved); };
  }, [profileId, initialSaved]);

  const toggleSaved = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/profiles/${encodeURIComponent(profileId)}/save`, { method: saved ? "DELETE" : "PUT" });
      const result = await response.json() as { saved?: boolean; error?: string };
      if (!response.ok || typeof result.saved !== "boolean") {
        throw new Error(result.error ?? "프로필 저장 상태를 변경하지 못했습니다.");
      }
      setSaved(result.saved);
      window.dispatchEvent(new CustomEvent("na-ui-gyeol:profile-saved", { detail: { profileId, saved: result.saved } }));
    } catch (requestError) {
      console.error("Could not update saved profile", requestError);
      setError(requestError instanceof Error ? requestError.message : "프로필 저장 상태를 변경하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };

  return <div className={`${styles.container} ${compact ? styles.compact : ""}`}>
    <button className={styles.button} type="button" aria-label={saved ? "관심 인연에서 프로필 저장 취소" : "관심 인연에 프로필 저장"} title={saved ? "프로필 저장 취소" : "관심 인연에 저장"} aria-pressed={saved} disabled={busy} onClick={() => void toggleSaved()}>
      <Heart aria-hidden="true" size={compact ? 20 : 17} fill={saved ? "currentColor" : "none"}/>
      {!compact && (saved ? "관심 인연에 저장됨" : "관심 인연에 저장")}
    </button>
    {error&&<p role="alert">{error}</p>}
  </div>;
}
