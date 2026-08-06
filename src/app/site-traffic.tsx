"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { getVisitorId } from "../lib/visitor-id";
import styles from "./site-header.module.css";

type SiteStats = { dailyViews: number; liveUsers: number };

export default function SiteTraffic() {
  const pathname = usePathname();
  const [stats, setStats] = useState<SiteStats | null>(null);

  useEffect(() => {
    const visitorId = getVisitorId();
    const viewKey = `na-ui-gyeol-view:${pathname}`;
    const send = async (action: "view" | "heartbeat") => {
      const response = await fetch("/api/site-stats", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, path: pathname, visitorId }),
      });
      if (response.ok) setStats(await response.json() as SiteStats);
    };
    const action = sessionStorage.getItem(viewKey) ? "heartbeat" : "view";
    sessionStorage.setItem(viewKey, "1");
    void send(action);
    const interval = window.setInterval(() => void send("heartbeat"), 25_000);
    return () => window.clearInterval(interval);
  }, [pathname]);

  return <div className={styles.traffic} aria-label="사이트 실시간 현황">
    <span>오늘 <b>{stats?.dailyViews.toLocaleString("ko-KR") ?? "--"}</b></span>
    <span className={styles.live}><i aria-hidden="true" />현재 <b>{stats?.liveUsers ?? "--"}</b></span>
  </div>;
}