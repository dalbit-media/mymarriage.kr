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
  photos: { index: number; views: number; recentViews: number; previousViews: number }[];
};

function useProfileStats() {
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

  return {stats,loading,error};
}

export default function ProfileStatsPanel() {
  const {stats,loading,error} = useProfileStats();
  const saveRate = stats?.uniqueVisitors ? Math.round(stats.saves / stats.uniqueVisitors * 100) : 0;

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
    </>}
  </section>;
}

export function PhotoReactions({photos}:{photos:string[]}) {
  const {stats,loading,error} = useProfileStats();
  const topPhoto = stats?.photos.filter(photo=>Boolean(photos[photo.index]) && photo.recentViews>0)
    .sort((left,right)=>right.recentViews-left.recentViews || left.index-right.index)[0];
  const change = topPhoto ? topPhoto.recentViews-topPhoto.previousViews : 0;
  return <section className={styles.photoSection} aria-labelledby="photo-reactions-title">
    <div className={styles.photoHeading}><div><p>PHOTO PERFORMANCE</p><h2 id="photo-reactions-title">사진별 반응</h2></div><span>최근 30일 가장 많이 본 사진</span></div>
    {loading?<p className={styles.message} role="status">사진 반응을 불러오는 중입니다.</p>:error?<p className={styles.error} role="alert">{error}</p>:topPhoto?<article className={styles.topPhoto}>
      <div className={styles.photoFrame}><Image src={photos[topPhoto.index]} alt={`프로필 사진 ${topPhoto.index+1}`} width={120} height={150} unoptimized/></div>
      <div className={styles.photoCopy}><strong>{topPhoto.index===0?"대표 사진":`사진 ${topPhoto.index+1}`}</strong><b>최근 30일 {topPhoto.recentViews.toLocaleString("ko-KR")}명</b><small>이전 30일 대비 {change===0?"변화 없음":`${change>0?"+":"−"}${Math.abs(change).toLocaleString("ko-KR")}명`} · 이전 {topPhoto.previousViews.toLocaleString("ko-KR")}명</small></div>
    </article>:<p className={styles.message}>{photos.length?"최근 30일에 확인된 사진 반응이 없습니다.":"등록된 사진이 없습니다."}</p>}
    <p className={styles.note}>사진을 실제로 확인한 다른 회원 수입니다. 같은 회원이 여러 번 봐도 기간별로 한 명으로 집계되며, 본인의 조회는 제외됩니다.</p>
  </section>;
}
