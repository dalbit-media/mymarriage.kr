"use client";

import { ArrowUpRight, Camera, ListFilter, Mail, Megaphone, MessageCircle, Phone } from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import SiteHeader from "../site-header";
import ResponsiveImage from "../responsive-image";
import ShareButton from "../share-button";
import { categories, effectiveBid, FairAd, fairAdsStorageKey, seedAds } from "./fair-data";
import styles from "./online-fair.module.css";

const subscribe=(notify:()=>void)=>{window.addEventListener("storage",notify);window.addEventListener("na-ui-gyeol:fair-ads",notify);return()=>{window.removeEventListener("storage",notify);window.removeEventListener("na-ui-gyeol:fair-ads",notify);};};
const getSnapshot=()=>localStorage.getItem(fairAdsStorageKey)??"[]";
const getServerSnapshot=()=>"[]";
const optimizedImages=new Set(seedAds.map(ad=>ad.image));
function contactIcon(href:string){if(href.startsWith("tel:"))return Phone;if(href.startsWith("sms:"))return MessageCircle;if(href.startsWith("mailto:"))return Mail;if(href.includes("instagram"))return Camera;return ArrowUpRight;}
function AdvertiseCard(){return <article className={`${styles.card} ${styles.inquiryCard}`}><div className={styles.inquiryVisual}><Megaphone aria-hidden="true"/><span>YOUR BRAND HERE</span></div><div className={styles.cardBody}><div><small>웨딩 브랜드를 위한 자리</small><h3>여기에 광고하세요</h3><p>예비부부가 웨딩 파트너를 찾는 순간, 당신의 브랜드를 자연스럽게 소개하세요.</p></div><Link href="/online-fair/manage"><Megaphone aria-hidden="true"/>여기에 광고하기<ArrowUpRight aria-hidden="true"/></Link></div></article>}

function FairImage({ad}:{ad:FairAd}){
  return <div className={styles.image}>
    <ResponsiveImage src={ad.image} alt={`${ad.title} 광고 이미지`} sizes="(max-width: 600px) calc(100vw - 36px), (max-width: 900px) 44vw, 29vw" fit={ad.imageFit} unoptimized={!optimizedImages.has(ad.image)}/>
    <span>{ad.category}</span>
  </div>;
}

export default function OnlineFairPage(){
  const [active,setActive]=useState("전체");
  const customSnapshot=useSyncExternalStore(subscribe,getSnapshot,getServerSnapshot);
  let customAds:FairAd[]=[];try{customAds=JSON.parse(customSnapshot) as FairAd[];}catch{}
  const allAds=[...customAds,...seedAds];
  const ranked=allAds.map(ad=>({...ad,bid:effectiveBid(ad,allAds)})).filter(ad=>active==="전체"||ad.category===active).sort((a,b)=>b.bid-a.bid||a.title.localeCompare(b.title,"ko"));
  const cards=[
    ...ranked.map(ad=>{const Icon=contactIcon(ad.href);return <article className={`${styles.card} ${styles[ad.accent]}`} key={ad.id}><FairImage key={ad.image} ad={ad}/><div className={styles.cardBody}><div><small>{ad.location}</small><h3>{ad.title}</h3><p>{ad.description}</p></div><a href={ad.href} target={ad.href.startsWith("http")?"_blank":undefined} rel={ad.href.startsWith("http")?"noreferrer":undefined}><Icon aria-hidden="true"/>{ad.contact}<ArrowUpRight aria-hidden="true"/></a></div></article>}),
    ...(active==="전체"?[<AdvertiseCard key="advertise-empty-filters"/>]:[]),
  ];
  return <div className={styles.page}>
    <SiteHeader />
    <main>
      <section className={styles.intro}><div><p className={styles.eyebrow}>NAUIGYEOL ONLINE FAIR</p><h1>온라인 박람회</h1></div><div><p>결혼을 만드는 모든 사람을 한곳에서 만나보세요. 장소부터 꽃 한 송이, 여행과 음악까지 필요한 파트너를 직접 비교하고 연락할 수 있습니다.</p><a href="#partners">업체 둘러보기 <span>↓</span></a><ShareButton title="온라인 결혼 박람회 | 나의결혼" description="결혼 준비에 필요한 웨딩 파트너를 한곳에서 비교하고 직접 만나보세요." path="/online-fair" image="/online-fair/opengraph-image" label="박람회 공유하기" tone="dark" /></div></section>
      <section className={styles.directory} id="partners">
        <div className={styles.directoryHeading}><div><p className={styles.eyebrow}>WEDDING PARTNERS</p><h2>결혼 준비의 모든 파트너</h2></div><p><strong>{ranked.length}</strong>개의 업체를 만나보세요</p></div>
        <div className={styles.filters} role="group" aria-label="업종 필터"><ListFilter className={styles.filterIcon} aria-hidden="true"/><button type="button" className={active==="전체"?styles.active:""} aria-pressed={active==="전체"} onClick={()=>setActive("전체")}>전체</button>{categories.map(category=><button type="button" className={active===category?styles.active:""} aria-pressed={active===category} onClick={()=>setActive(category)} key={category}>{category}</button>)}</div>
        <div className={styles.grid}>{cards}</div>
      </section>
    </main>
  </div>;
}