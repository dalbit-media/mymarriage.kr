"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

function send(payload:Record<string,unknown>){void fetch("/api/telemetry",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload),keepalive:true}).catch(()=>undefined);}

export function recordProductEvent(event:string,source:string,metadata?:Record<string,unknown>){send({event,source,path:window.location.pathname,metadata});}

export default function ProductTelemetry(){
  const pathname=usePathname();
  useEffect(()=>{if(!pathname.startsWith("/admin"))send({event:"page_view",source:"navigation",path:pathname})},[pathname]);
  useEffect(()=>{
    const recordClick=(event:MouseEvent)=>{
      if(window.location.pathname.startsWith("/admin"))return;
      const target=(event.target as Element|null)?.closest("a,button");
      if(!target||target.closest("[data-telemetry-ignore]"))return;
      const label=(target.getAttribute("data-telemetry")||target.getAttribute("aria-label")||target.textContent||target.tagName).replace(/\s+/g," ").trim().slice(0,120);
      const destination=target instanceof HTMLAnchorElement?target.getAttribute("href")||"":"";
      send({event:"ui_click",source:"global",path:window.location.pathname,label,metadata:{destination}});
    };
    document.addEventListener("click",recordClick,{capture:true});
    return()=>document.removeEventListener("click",recordClick,{capture:true});
  },[]);
  return null;
}
