"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { broadcastSessionChange, localSessionChangeEvent, sessionChangeKey } from "./session-change";

export default function SessionBoundary({children}:{children:ReactNode}){
  const router=useRouter();
  const baseline=useRef<string|null|undefined>(undefined);
  const acceptNext=useRef(false);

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
          if(first||acceptNext.current){baseline.current=id;acceptNext.current=false;}
          else if(baseline.current!==id){baseline.current=id;router.refresh();}
          if(first)broadcastSessionChange();
        }catch(cause){
          if(!active||controller.signal.aborted||current!==sequence)return;
          console.error("Could not verify session",cause);
        }
      })();
    };
    const onLocalChange=()=>{acceptNext.current=true;check();};
    const onStorage=(event:StorageEvent)=>{if(event.key===sessionChangeKey)check();};
    const onVisible=()=>{if(document.visibilityState==="visible")check();};
    check();
    window.addEventListener(localSessionChangeEvent,onLocalChange);
    window.addEventListener("storage",onStorage);
    window.addEventListener("focus",onVisible);
    window.addEventListener("pageshow",onVisible);
    document.addEventListener("visibilitychange",onVisible);
    const interval=window.setInterval(onVisible,60000);
    return()=>{active=false;request?.abort();window.clearInterval(interval);window.removeEventListener(localSessionChangeEvent,onLocalChange);window.removeEventListener("storage",onStorage);window.removeEventListener("focus",onVisible);window.removeEventListener("pageshow",onVisible);document.removeEventListener("visibilitychange",onVisible);};
  },[router]);

  return <>{children}</>;
}
