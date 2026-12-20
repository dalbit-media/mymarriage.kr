"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { CatalogProfile, seedProfiles } from "./catalog-data";
import styles from "./home.module.css";
import PaymentModal, { MembershipPlan } from "./payment-modal";
import ProfileCard from "./profile-card";
import SiteHeader from "./site-header";

const weddingSlides = [
  {
    image: "https://images.pexels.com/photos/14348498/pexels-photo-14348498.jpeg?auto=compress&cs=tinysrgb&w=1800",
    alt: "어두운 스튜디오에서 촬영한 한국 스타일의 신랑과 신부",
  },
  {
    image: "https://images.pexels.com/photos/11965603/pexels-photo-11965603.jpeg?auto=compress&cs=tinysrgb&w=1800",
    alt: "검은 배경 앞에서 서로를 바라보는 한국 스타일의 신혼부부",
  },
];

const subscribeToCatalog = (notify:()=>void) => { window.addEventListener("storage",notify); return () => window.removeEventListener("storage",notify); };
const getCatalogSnapshot = () => localStorage.getItem("na-ui-gyeol-latest-catalog-profile")??"";
const getServerCatalogSnapshot = () => "";

export default function Home() {
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentSource, setPaymentSource] = useState("catalog");
  const [membershipActive, setMembershipActive] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const savedCatalogProfile = useSyncExternalStore(subscribeToCatalog,getCatalogSnapshot,getServerCatalogSnapshot);
  let profiles = seedProfiles;
  if(savedCatalogProfile)try{const latest=JSON.parse(savedCatalogProfile) as CatalogProfile;if(latest.image&&latest.registeredAt)profiles=[latest,...seedProfiles].sort((a,b)=>Date.parse(b.registeredAt)-Date.parse(a.registeredAt));}catch{}

  useEffect(() => {
    void fetch("/api/payments",{cache:"no-store"}).then(async response=>{
      if(!response.ok)return;
      const membership=await response.json() as {active:boolean};
      setMembershipActive(membership.active);
    }).catch(error=>console.error("Could not load membership status",error));
  }, []);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const interval = window.setInterval(() => {
      setActiveSlide((current) => (current + 1) % weddingSlides.length);
    }, 5500);
    return () => window.clearInterval(interval);
  }, []);

  function openPayment(source:string) {
    setPaymentSource(source);
    setPaymentOpen(true);
  }

  function recordPaymentAttempt(plan:MembershipPlan,price:number) {
    const telemetry = { event:"payment_attempt",plan,price,source:paymentSource,timestamp:new Date().toISOString() };
    try {
      const previous = JSON.parse(localStorage.getItem("na-ui-gyeol-telemetry") ?? "[]") as unknown[];
      localStorage.setItem("na-ui-gyeol-telemetry",JSON.stringify([...previous,telemetry].slice(-50)));
    } catch { localStorage.setItem("na-ui-gyeol-telemetry",JSON.stringify([telemetry])); }
    void fetch("/api/telemetry",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(telemetry),keepalive:true}).catch(()=>undefined);
    window.dispatchEvent(new CustomEvent("na-ui-gyeol:telemetry",{detail:telemetry}));
  }

  return (
    <div className={styles.page}>
      <SiteHeader tone="dark" />

      <main>
        <section className={styles.hero}>
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>가장 합리적인 결정사</p>
            <h1>나의결혼</h1>
            <h2>좋은 인연을 부담없이 익명으로</h2>
            <p className={styles.description}>주요 결혼정보회사보다 합리적인 이용료로, 회원과 회원이 직접 만나는 C2C 매칭을 경험해 보세요.</p>
            <div className={styles.heroActions}><Link className={styles.heroPrimary} href="/profile">무료로 익명 프로필 등록 <span>→</span></Link><button className={styles.heroSecondary} type="button" onClick={() => document.querySelector("#catalog")?.scrollIntoView({behavior:"smooth"})}>인연 둘러보기</button></div>
            <div className={styles.trustLine}><span>✓ C2C 직접 매칭</span><span>✓ 검증된 회원 풀</span><span>✓ 90%+ 비용 절감</span></div>
          </div>
          <div className={styles.heroSlider} aria-roledescription="carousel" aria-label="아름다운 웨딩 장면">
            <div className={styles.slides} aria-live="off">
              {weddingSlides.map((slide, index) => <div className={`${styles.weddingSlide} ${activeSlide===index?styles.activeSlide:""}`} style={{backgroundImage:`url(${slide.image})`}} role="img" aria-label={slide.alt} aria-hidden={activeSlide!==index} key={slide.image}/>) }
            </div>
            <div className={styles.slideControls}>
              <button type="button" aria-label="이전 웨딩 사진" title="이전 사진" onClick={()=>setActiveSlide((activeSlide-1+weddingSlides.length)%weddingSlides.length)}>←</button>
              <div>{weddingSlides.map((slide,index)=><button type="button" aria-label={`${index+1}번째 웨딩 사진 보기`} aria-current={activeSlide===index?"true":undefined} onClick={()=>setActiveSlide(index)} key={slide.image}/>)}</div>
              <button type="button" aria-label="다음 웨딩 사진" title="다음 사진" onClick={()=>setActiveSlide((activeSlide+1)%weddingSlides.length)}>→</button>
            </div>
          </div>
        </section>

        <section className={styles.catalog} id="catalog">
          <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>LATEST REGISTERED PROFILES</p><h2>방금 등록된 새로운 인연</h2></div><p>익명으로 프로필을 등록하고 인연을 만나보세요.</p></div>
          <div className={styles.profileGrid}>
            {profiles.map(profile => <ProfileCard
              key={`${profile.name}-${profile.registeredAt}`}
              name={profile.name}
              meta={profile.meta}
              standout={profile.tags[1]}
              image={profile.image}
              emojis={profile.emojis}
              bio={profile.bio}
              tags={profile.tags}
              location={profile.tags[2]}
              href={membershipActive&&profile.id?`/profiles/${profile.id}`:undefined}
              locked={!membershipActive}
              onAction={membershipActive?undefined:()=>openPayment("catalog_profile")}
            />)}
          </div>
          <button className={styles.catalogCta} type="button" disabled={membershipActive} onClick={() => openPayment("catalog_cta")}>{membershipActive?"프로필 열람 가능":"전체 프로필 둘러보기"} <span>→</span></button>
        </section>

        <section className={styles.how} id="how"><div><p className={styles.eyebrow}>HOW DIRECT MATCHING WORKS</p><h2>중개는 가볍게,<br />선택은 넓게</h2></div><ol><li><span>01</span><h3>검증된 회원 풀 참여</h3><p>결혼 의지가 분명한 회원이 직접 프로필을 만들고 인증합니다.</p></li><li><span>02</span><h3>C2C로 직접 탐색</h3><p>중개인이 정한 소수 후보가 아닌 더 큰 회원 풀에서 직접 인연을 찾습니다.</p></li><li><span>03</span><h3>서로 선택한 매칭</h3><p>두 사람의 관심이 일치할 때만 안전하게 연결되어 관계를 시작합니다.</p></li></ol></section>
      </main>

      <PaymentModal open={paymentOpen} mode="membership" onClose={()=>setPaymentOpen(false)} onMembershipAttempt={recordPaymentAttempt}/>
    </div>
  );
}
