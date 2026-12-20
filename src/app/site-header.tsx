"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import BrandLogo from "./brand-logo";
import SiteTraffic from "./site-traffic";
import styles from "./site-header.module.css";

const navigation = [
  { href:"/#catalog", label:"인연 둘러보기" },
  { href:"/#how", label:"이용 방법" },
  { href:"/stories", label:"결혼 이야기" },
  { href:"/online-fair", label:"온라인 박람회" },
  { href:"/ir", label:"IR 자료" },
];

export default function SiteHeader({ tone="light" }:{ tone?:"light"|"dark" }) {
  const [open,setOpen]=useState(false);
  const [authenticated,setAuthenticated]=useState(false);
  useEffect(()=>{void fetch("/api/auth/session",{cache:"no-store"}).then(response=>response.json() as Promise<{user:unknown|null}>).then(result=>setAuthenticated(Boolean(result.user))).catch(()=>setAuthenticated(false))},[]);
  const accountLink=authenticated?{href:"/profile",label:"내 프로필"}:{href:"/signup",label:"로그인"};
  return <header className={`${styles.header} ${tone==="dark"?styles.dark:styles.light}`}>
    <BrandLogo />
    <nav className={styles.desktopNav} aria-label="주요 메뉴">
      {navigation.map(item=><Link href={item.href} key={item.href}>{item.label}</Link>)}
    </nav>
    <div className={styles.headerActions}><SiteTraffic /><Link className={styles.loginButton} href={accountLink.href}>{accountLink.label}</Link></div>
    <button className={styles.menuButton} type="button" aria-label={open?"메뉴 닫기":"메뉴 열기"} aria-expanded={open} aria-controls="mobile-navigation" onClick={()=>setOpen(current=>!current)}>
      {open?<X aria-hidden="true"/>:<Menu aria-hidden="true"/>}
    </button>
    <div className={`${styles.mobilePanel} ${open?styles.mobilePanelOpen:""}`} id="mobile-navigation">
      <nav aria-label="모바일 주요 메뉴">
        {navigation.map(item=><Link href={item.href} key={item.href} onClick={()=>setOpen(false)}>{item.label}<span aria-hidden="true">→</span></Link>)}
        <Link href={accountLink.href} onClick={()=>setOpen(false)}>{accountLink.label}<span aria-hidden="true">→</span></Link>
      </nav>
    </div>
  </header>;
}