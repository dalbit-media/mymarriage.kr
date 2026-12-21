"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { broadcastSessionChange, localSessionChangeEvent, sessionChangeKey } from "./session-change";
import styles from "./session-boundary.module.css";

export default function SessionBoundary({children}:{children:ReactNode}){
  const [changed,setChanged]=useState(false);
  const [error,setError]=useState(false);
  const baseline=useRef<string|null|undefined>(undefined);
  const acceptNext=useRef(false);
  const checkRef=useRef<()=>void>(()=>{});
  const heading=useRef<HTMLHeadingElement>(null);

  useEffect(()=>{
    let active=true;
    let request:AbortController|undefined;
    let sequence=0;
    const check=()=>{
      request?.abort();
      const controller=new AbortController();
      request=controller;
      const current=++sequence;
      void (async()=>{
        try{
          const response=await fetch("/api/auth/session",{cache:"no-store",signal:controller.signal});
          if(!response.ok)throw new Error(`Session request failed: ${response.status}`);
          const data:unknown=await response.json();
          if(!data||typeof data!=="object"||!("user" in data))throw new Error("Invalid session response");
          const user=data.user;
          let id:string|null;
          if(user===null)id=null;
          else if(user&&typeof user==="object"&&"id" in user&&typeof user.id==="string")id=user.id;
          else throw new Error("Invalid session user");
          if(!active||current!==sequence)return;
          const first=baseline.current===undefined;
          if(first||acceptNext.current){baseline.current=id;acceptNext.current=false;setChanged(false);}
          else setChanged(baseline.current!==id);
          setError(false);
          if(first)broadcastSessionChange();
        }catch(cause){
          if(!active||controller.signal.aborted||current!==sequence)return;
          console.error("Could not verify session",cause);
          setError(true);
        }
      })();
    };
    const onLocalChange=()=>{acceptNext.current=true;check();};
    const onStorage=(event:StorageEvent)=>{if(event.key===sessionChangeKey)check();};
    const onVisible=()=>{if(document.visibilityState==="visible")check();};
    checkRef.current=check;
    check();
    window.addEventListener(localSessionChangeEvent,onLocalChange);
    window.addEventListener("storage",onStorage);
    window.addEventListener("focus",onVisible);
    window.addEventListener("pageshow",onVisible);
    document.addEventListener("visibilitychange",onVisible);
    const interval=window.setInterval(onVisible,60000);
    return()=>{active=false;request?.abort();window.clearInterval(interval);window.removeEventListener(localSessionChangeEvent,onLocalChange);window.removeEventListener("storage",onStorage);window.removeEventListener("focus",onVisible);window.removeEventListener("pageshow",onVisible);document.removeEventListener("visibilitychange",onVisible);};
  },[]);

  useEffect(()=>{if(changed)heading.current?.focus();},[changed]);

  return <>
    <div className={styles.content} inert={changed||undefined} aria-hidden={changed||undefined}>{children}</div>
    {changed?<div className={styles.backdrop}><section className={styles.dialog} role="alertdialog" aria-modal="true" aria-labelledby="session-changed-title" aria-describedby="session-changed-description">
      <h2 id="session-changed-title" ref={heading} tabIndex={-1}>로그인 상태가 변경되었어요</h2>
      <p id="session-changed-description">다른 탭이나 기기에서 계정이 변경되었거나 로그인이 만료되었습니다. 안전하게 계속하려면 새로고침해 주세요. 저장하지 않은 내용은 사라질 수 있습니다.</p>
      <button type="button" onClick={()=>window.location.reload()}>새로고침하고 계속하기</button>
    </section></div>:error?<div className={styles.error} role="status">로그인 상태를 확인하지 못했습니다. 연결을 확인해 주세요. <button type="button" onClick={()=>checkRef.current()}>다시 확인</button></div>:null}
  </>;
}
