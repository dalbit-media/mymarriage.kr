"use client";

import Script from "next/script";
import { useEffect, useState } from "react";

export default function GoogleAnalytics() {
  const [measurementId,setMeasurementId]=useState("");
  useEffect(()=>{
    void fetch("/api/public-config",{cache:"no-store"}).then(async response=>{
      if(!response.ok)throw new Error(`Public configuration request failed: ${response.status}`);
      const config=await response.json() as {googleAnalyticsId?:string};
      setMeasurementId(config.googleAnalyticsId?.trim()??"");
    }).catch(error=>console.error("Could not load analytics configuration",error));
  },[]);
  if(!measurementId)return null;

  return <>
    <Script src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`} strategy="afterInteractive"/>
    <Script id="google-analytics" strategy="afterInteractive">{`
      window.dataLayer = window.dataLayer || [];
      function gtag(){dataLayer.push(arguments);}
      gtag('js', new Date());
      gtag('config', '${measurementId.replaceAll("'","")}');
    `}</Script>
  </>;
}
