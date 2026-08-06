"use client";

import { ArrowUp } from "lucide-react";
import { useEffect, useState } from "react";
import styles from "./scroll-to-top.module.css";

export default function ScrollToTop() {
  const [visible,setVisible]=useState(false);

  useEffect(()=>{
    const updateVisibility=()=>setVisible(window.scrollY>500&&document.documentElement.scrollHeight>window.innerHeight);
    updateVisibility();
    window.addEventListener("scroll",updateVisibility,{passive:true});
    window.addEventListener("resize",updateVisibility);
    return ()=>{window.removeEventListener("scroll",updateVisibility);window.removeEventListener("resize",updateVisibility)};
  },[]);

  if(!visible)return null;
  return <button className={styles.button} type="button" aria-label="페이지 맨 위로 이동" title="맨 위로" onClick={()=>window.scrollTo({top:0,behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"})}><ArrowUp aria-hidden="true"/></button>;
}
