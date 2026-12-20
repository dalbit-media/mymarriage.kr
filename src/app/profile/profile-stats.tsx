"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import styles from "./profile-stats.module.css";

type ProfileStats = {
  totalViews: number;
  uniqueVisitors: number;
  recentVisitors: number;
  saves: number;
  recentSaves: number;
  receivedInterests: number;
  photos: { index: number; views: number; recentViews: number }[];
};

export default function ProfileStatsPanel({ photos }: { photos: string[] }) {
  const [stats, setStats] = useState<ProfileStats|null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void fetch("/api/profile/stats", { cache: "no-store" }).then(async (response) => {
      const result = await response.json() as ProfileStats & { error?: string };
      if (!response.ok) throw new Error(result.error ?? "프로필 통계를 불러오지 못했습니다.");
      if (active) setStats(result);
    }).catch((requestError: unknown) => {
      console.error("Could not load profile statistics", requestError);
      if (active) setError(requestError instanceof Error ? requestError.message : "프로필 통계를 불러오지 못했습니다.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const saveRate = stats?.uniqueVisitors ? Math.round(stats.saves / stats.uniqueVisitors * 100) : 0;
  const rankedPhotos = stats?.photos ? [...stats.photos].sort((left, right) => right.views - left.views || left.index - right.index) : [];

  return <section className={styles.panel}>
    <header className={styles.heading}>
      <div><p>PROFILE PERFORMANCE</p><h2>프로필 통계</h2></div>
      <span>최근 30일과 누적 성과를 확인해 보세요.</span>
    </header>
    {loading?<p className={styles.message} role="status">통계를 불러오는 중입니다.</p>:error?<p className={styles.error} role="alert">{error}</p>:stats&&<>
      <div className={styles.metrics}>
        <article><span>프로필 방문자</span><strong>{stats.uniqueVisitors.toLocaleString("ko-KR")}명</strong><small>최근 30일 {stats.recentVisitors.toLocaleString("ko-KR")}명 · 누적 조회 {stats.totalViews.toLocaleString("ko-KR")}회</small></article>
        <article><span>프로필 저장</span><strong>{stats.saves.toLocaleString("ko-KR")}명</strong><small>최근 30일 +{stats.recentSaves.toLocaleString("ko-KR")}명</small></article>
        <article><span>받은 관심</span><strong>{stats.receivedInterests.toLocaleString("ko-KR")}건</strong><small>다른 회원이 보낸 관심 표현</small></article>
        <article><span>저장 전환율</span><strong>{saveRate}%</strong><small>방문자 중 현재 프로필을 저장한 비율</small></article>
      </div>
      <section className={styles.photoSection}>
        <div className={styles.photoHeading}><div><p>PHOTO PERFORMANCE</p><h3>사진별 반응</h3></div><span>사진이 화면에 표시되면 조회로 집계됩니다.</span></div>
        {rankedPhotos.length? <div className={styles.photoGrid}>{rankedPhotos.map((photo) => <article key={photo.index}>
          <div className={styles.photoFrame}>{photos[photo.index]?<Image src={photos[photo.index]} alt={`프로필 사진 ${photo.index+1}`} width={320} height={400} unoptimized/>:<span>사진 없음</span>}</div>
          <div className={styles.photoCopy}><strong>{photo.index===0?"대표 사진":`사진 ${photo.index+1}`}</strong><b>{photo.views.toLocaleString("ko-KR")}명</b><small>최근 30일 {photo.recentViews.toLocaleString("ko-KR")}명</small></div>
        </article>)}</div>:<p className={styles.message}>등록된 사진이 없습니다.</p>}
        <p className={styles.note}>사진별 조회는 통계 기능 적용 이후, 다른 회원이 사진을 실제로 확인한 경우부터 집계됩니다. 본인의 조회는 포함되지 않습니다.</p>
      </section>
    </>}
  </section>;
}
